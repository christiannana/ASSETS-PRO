import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  absenceReason,
  planLineFor,
  PlanLine,
} from '../../common/depreciation/depreciation-engine';
import { moneyToNumber } from '../../common/assets/money';
import { conflict } from '../../common/referentials/http';
import {
  SiteScope,
  SiteScopeService,
} from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { AuditService, AuditWrite } from '../audit/audit.service';
import { AuditAction } from '../audit/enums/audit-action.enum';
import {
  ASSET_COLUMNS,
  buildAssetPlan,
  CalculationParameters,
  DepreciableAsset,
  IgnoreCode,
} from './depreciation-asset';
import { DepreciationParametersService } from './depreciation-parameters.service';
import {
  ASSET_PLACE_JOINS,
  auditSnapshot,
  exerciceLockSql,
  sameDepreciation,
  siteScopeSql,
  STORED_COLUMNS,
  StoredDepreciation,
  sumMoney,
} from './depreciation-sql';
import { CalculateDepreciationDto } from './dto/depreciation.dto';

/** Assets processed per round trip: queries per calculation = rounds × 5, whatever the asset count. */
export const CALCULATION_BATCH_SIZE = 500;
const MAX_DETAIL_LINES = 200;
const MAX_IGNORED_LISTED = 1000;
const NIL_UUID = '00000000-0000-0000-0000-000000000000';

type LineAction = 'CREE' | 'MODIFIE' | 'INCHANGE' | 'VERROUILLE' | 'SUPPRIME';

interface Ignored {
  bienId: string;
  codeBien: string | null;
  code: IgnoreCode;
}

interface DetailLine {
  bienId: string;
  codeBien: string;
  action: LineAction;
  dotation: number | null;
  cumulAmortissements: number | null;
  valeurNetteComptable: number | null;
  mode: string | null;
}

interface PendingWrite {
  asset: DepreciableAsset;
  line: PlanLine;
  before: StoredDepreciation | null;
}

interface Totals {
  dotation: string[];
  cumul: string[];
  vnc: string[];
}

interface Run {
  calcules: number;
  inchanges: number;
  verrouilles: number;
  supprimes: number;
  ignored: Ignored[];
  details: DetailLine[];
  detailCount: number;
  totals: Totals;
}

export interface CalculationResult {
  exercice: number;
  simulation: boolean;
  calcules: number;
  inchanges: number;
  verrouilles: number;
  supprimes: number;
  nombreIgnores: number;
  ignores: Ignored[];
  ignoresTronque: boolean;
  totalDotation: number;
  totalCumul: number;
  totalVnc: number;
  lignes: DetailLine[];
  tronque: boolean;
}

@Injectable()
export class DepreciationCalculationService {
  private readonly logger = new Logger(DepreciationCalculationService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
    private readonly parameters: DepreciationParametersService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Computes (and, unless `simulation`, records) the depreciation of one exercice.
   * A simulation reads only; an execution is one transaction under the exercice lock.
   */
  async calculate(
    dto: CalculateDepreciationDto,
    actor: AuthenticatedUser,
  ): Promise<CalculationResult> {
    const parameters = await this.parameters.load();
    const scope = await this.scope.getScope(actor.userId);
    if (dto.simulation) {
      return this.run(
        this.dataSource.manager,
        dto,
        scope,
        parameters,
        actor,
        false,
      );
    }
    const result = await this.dataSource.transaction(async (manager) => {
      const lock = exerciceLockSql(dto.exercice);
      await manager.query(lock.sql, lock.params);
      return this.run(manager, dto, scope, parameters, actor, true);
    });
    this.logger.log({
      msg: 'Amortissements calculés',
      userId: actor.userId,
      exercice: dto.exercice,
      calcules: result.calcules,
      inchanges: result.inchanges,
      verrouilles: result.verrouilles,
      supprimes: result.supprimes,
      ignores: result.nombreIgnores,
    });
    return result;
  }

  private async run(
    manager: EntityManager,
    dto: CalculateDepreciationDto,
    scope: SiteScope,
    parameters: CalculationParameters,
    actor: AuthenticatedUser,
    write: boolean,
  ): Promise<CalculationResult> {
    const state: Run = {
      calcules: 0,
      inchanges: 0,
      verrouilles: 0,
      supprimes: 0,
      ignored: [],
      details: [],
      detailCount: 0,
      totals: { dotation: [], cumul: [], vnc: [] },
    };

    const params: unknown[] = [NIL_UUID];
    let filters = siteScopeSql(scope, params);
    if (dto.siteId) {
      params.push(dto.siteId);
      filters += ` AND s.id = $${params.length}`;
    }
    if (dto.categorieId) {
      params.push(dto.categorieId);
      filters += ` AND b.categorie_id = $${params.length}`;
    }
    if (dto.bienIds?.length) {
      params.push(dto.bienIds);
      filters += ` AND b.id = ANY($${params.length}::uuid[])`;
    }
    const batchSql = `/* amortissements-biens-lot */
      SELECT ${ASSET_COLUMNS}
      FROM biens_immos b ${ASSET_PLACE_JOINS}
      WHERE b.deleted_at IS NULL AND b.id > $1 ${filters}
      ORDER BY b.id
      LIMIT ${CALCULATION_BATCH_SIZE}`;

    for (;;) {
      const batch = await manager.query<DepreciableAsset[]>(batchSql, params);
      if (batch.length === 0) {
        break;
      }
      await this.processBatch(
        manager,
        batch,
        dto.exercice,
        parameters,
        actor,
        write,
        state,
      );
      if (batch.length < CALCULATION_BATCH_SIZE) {
        break;
      }
      params[0] = batch[batch.length - 1].id;
    }

    if (dto.bienIds?.length) {
      await this.addMissingAssets(manager, dto.bienIds, scope, state);
    }

    if (
      write &&
      state.verrouilles > 0 &&
      state.calcules === 0 &&
      state.inchanges === 0 &&
      state.supprimes === 0
    ) {
      throw conflict(
        'EXERCICE_VERROUILLE',
        `L’exercice ${dto.exercice} est verrouillé : aucune ligne ne peut être recalculée.`,
        { exercice: dto.exercice },
      );
    }
    return this.toResult(dto, state);
  }

  private async processBatch(
    manager: EntityManager,
    batch: DepreciableAsset[],
    exercice: number,
    parameters: CalculationParameters,
    actor: AuthenticatedUser,
    write: boolean,
    state: Run,
  ): Promise<void> {
    const stored = await manager.query<StoredDepreciation[]>(
      `/* amortissements-existants */
       SELECT ${STORED_COLUMNS}
       FROM amortissements_biens a
       WHERE a.exercice = $1 AND a.deleted_at IS NULL
         AND a.bien_id = ANY($2::uuid[])`,
      [exercice, batch.map((asset) => asset.id)],
    );
    const existingByAsset = new Map(stored.map((row) => [row.bienId, row]));
    const toWrite: PendingWrite[] = [];
    const toDelete: { asset: DepreciableAsset; row: StoredDepreciation }[] = [];

    for (const asset of batch) {
      const existing = existingByAsset.get(asset.id) ?? null;
      const built = buildAssetPlan(asset, parameters, exercice);
      let line: PlanLine | null = null;
      let ignore: IgnoreCode | null = null;
      if (!built.ok) {
        ignore = built.code;
      } else {
        line = planLineFor(built.plan, exercice);
        if (!line) {
          ignore = absenceReason(built.plan, exercice);
        }
      }

      if (existing?.verrouille) {
        // A locked line is final: never recalculated, never deleted.
        state.verrouilles += 1;
        this.addTotals(state, existing);
        this.addDetail(state, asset, 'VERROUILLE', existing);
        continue;
      }
      if (!line) {
        this.addIgnored(state, asset, ignore as IgnoreCode);
        if (existing) {
          state.supprimes += 1;
          toDelete.push({ asset, row: existing });
          this.addDetail(state, asset, 'SUPPRIME', null);
        }
        continue;
      }
      this.addTotals(state, line);
      if (existing && sameDepreciation(existing, line)) {
        state.inchanges += 1;
        this.addDetail(state, asset, 'INCHANGE', line);
        continue;
      }
      state.calcules += 1;
      toWrite.push({ asset, line, before: existing });
      this.addDetail(state, asset, existing ? 'MODIFIE' : 'CREE', line);
    }

    if (!write) {
      return;
    }
    await this.upsert(manager, toWrite, exercice, actor);
    await this.remove(manager, toDelete, exercice);
    const audits: AuditWrite[] = [
      ...toWrite.map(({ asset, line, before }) => ({
        bienId: asset.id,
        action: AuditAction.AMORTISSEMENT,
        before: before ? auditSnapshot(exercice, before) : null,
        after: auditSnapshot(exercice, line),
        referenceExterne: String(exercice),
      })),
      ...toDelete.map(({ asset, row }) => ({
        bienId: asset.id,
        action: AuditAction.AMORTISSEMENT,
        before: auditSnapshot(exercice, row),
        after: null,
        referenceExterne: String(exercice),
      })),
    ];
    await this.audit.recordMany(manager, audits);
  }

  /** One multi-row upsert; a locked line is protected by the `WHERE NOT verrouille` guard. */
  private async upsert(
    manager: EntityManager,
    items: PendingWrite[],
    exercice: number,
    actor: AuthenticatedUser,
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = await manager.query<{ bienId: string }[]>(
      `/* amortissements-ecriture */
       INSERT INTO amortissements_biens AS a (
         bien_id, exercice, date_debut_periode, date_fin_periode,
         base_amortissable, dotation, cumul_amortissements, valeur_nette_comptable,
         mode, calcule_le, calcule_par, verrouille, created_by, updated_by
       )
       SELECT t.bien_id, $1::int, t.debut, t.fin, t.base, t.dotation, t.cumul, t.vnc,
              t.mode, now(), $2::uuid, false, $2::uuid, $2::uuid
       FROM unnest(
         $3::uuid[], $4::date[], $5::date[], $6::numeric[],
         $7::numeric[], $8::numeric[], $9::numeric[], $10::text[]
       ) AS t(bien_id, debut, fin, base, dotation, cumul, vnc, mode)
       ON CONFLICT (bien_id, exercice) WHERE deleted_at IS NULL DO UPDATE SET
         date_debut_periode = EXCLUDED.date_debut_periode,
         date_fin_periode = EXCLUDED.date_fin_periode,
         base_amortissable = EXCLUDED.base_amortissable,
         dotation = EXCLUDED.dotation,
         cumul_amortissements = EXCLUDED.cumul_amortissements,
         valeur_nette_comptable = EXCLUDED.valeur_nette_comptable,
         mode = EXCLUDED.mode,
         calcule_le = now(),
         calcule_par = EXCLUDED.calcule_par,
         updated_by = EXCLUDED.updated_by,
         updated_at = now()
       WHERE NOT a.verrouille
       RETURNING a.bien_id AS "bienId"`,
      [
        exercice,
        actor.userId,
        items.map(({ asset }) => asset.id),
        items.map(({ line }) => line.dateDebutPeriode),
        items.map(({ line }) => line.dateFinPeriode),
        items.map(({ line }) => line.baseAmortissable),
        items.map(({ line }) => line.dotation),
        items.map(({ line }) => line.cumulAmortissements),
        items.map(({ line }) => line.valeurNetteComptable),
        items.map(({ line }) => line.mode),
      ],
    );
    if (rows.length !== items.length) {
      // Cannot happen under the exercice lock; refuse rather than write partially.
      throw conflict(
        'EXERCICE_VERROUILLE',
        `L’exercice ${exercice} a été verrouillé pendant le calcul.`,
        { exercice },
      );
    }
  }

  /** Hard delete of unlocked lines that no longer have a reason to exist (H7-12). */
  private async remove(
    manager: EntityManager,
    items: { row: StoredDepreciation }[],
    exercice: number,
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const [result] = await manager.query<{ removed: number }[]>(
      `/* amortissements-suppression */
       WITH removed AS (
         DELETE FROM amortissements_biens
         WHERE id = ANY($1::uuid[]) AND NOT verrouille
         RETURNING id
       )
       SELECT count(*)::int AS removed FROM removed`,
      [items.map(({ row }) => row.id)],
    );
    if (result?.removed !== items.length) {
      throw conflict(
        'EXERCICE_VERROUILLE',
        'Des lignes ont été verrouillées pendant le calcul.',
      );
    }
    this.logger.warn({
      msg: 'Lignes d’amortissement sans objet supprimées',
      exercice,
      lignes: items.length,
    });
  }

  private async addMissingAssets(
    manager: EntityManager,
    requested: string[],
    scope: SiteScope,
    state: Run,
  ): Promise<void> {
    const params: unknown[] = [requested];
    const scopeClause = siteScopeSql(scope, params);
    const visible = await manager.query<{ id: string }[]>(
      `/* amortissements-biens-visibles */
       SELECT b.id FROM biens_immos b ${ASSET_PLACE_JOINS}
       WHERE b.deleted_at IS NULL AND b.id = ANY($1::uuid[]) ${scopeClause}`,
      params,
    );
    const known = new Set(visible.map((row) => row.id));
    for (const id of requested) {
      if (!known.has(id)) {
        state.ignored.push({
          bienId: id,
          codeBien: null,
          code: 'BIEN_INTROUVABLE',
        });
      }
    }
  }

  private addTotals(
    state: Run,
    entry: {
      dotation: string;
      cumulAmortissements: string;
      valeurNetteComptable: string;
    },
  ): void {
    state.totals.dotation.push(entry.dotation);
    state.totals.cumul.push(entry.cumulAmortissements);
    state.totals.vnc.push(entry.valeurNetteComptable);
  }

  private addIgnored(
    state: Run,
    asset: DepreciableAsset,
    code: IgnoreCode,
  ): void {
    state.ignored.push({ bienId: asset.id, codeBien: asset.codeBien, code });
  }

  private addDetail(
    state: Run,
    asset: DepreciableAsset,
    action: LineAction,
    entry: {
      dotation: string;
      cumulAmortissements: string;
      valeurNetteComptable: string;
      mode: string;
    } | null,
  ): void {
    state.detailCount += 1;
    if (state.details.length >= MAX_DETAIL_LINES) {
      return;
    }
    state.details.push({
      bienId: asset.id,
      codeBien: asset.codeBien,
      action,
      dotation: entry ? moneyToNumber(entry.dotation) : null,
      cumulAmortissements: entry
        ? moneyToNumber(entry.cumulAmortissements)
        : null,
      valeurNetteComptable: entry
        ? moneyToNumber(entry.valeurNetteComptable)
        : null,
      mode: entry?.mode ?? null,
    });
  }

  private toResult(
    dto: CalculateDepreciationDto,
    state: Run,
  ): CalculationResult {
    return {
      exercice: dto.exercice,
      simulation: dto.simulation,
      calcules: state.calcules,
      inchanges: state.inchanges,
      verrouilles: state.verrouilles,
      supprimes: state.supprimes,
      nombreIgnores: state.ignored.length,
      ignores: state.ignored.slice(0, MAX_IGNORED_LISTED),
      ignoresTronque: state.ignored.length > MAX_IGNORED_LISTED,
      totalDotation: moneyToNumber(sumMoney(state.totals.dotation)) ?? 0,
      totalCumul: moneyToNumber(sumMoney(state.totals.cumul)) ?? 0,
      totalVnc: moneyToNumber(sumMoney(state.totals.vnc)) ?? 0,
      lignes: state.details,
      tronque: state.detailCount > state.details.length,
    };
  }
}
