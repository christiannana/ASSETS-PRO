import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { isTerminalStatus } from '../../common/assets/asset-rules';
import {
  canTreatGaps,
  GAP_STATUSES,
  gapChanges,
  gapHasEffect,
  isEffectlessGap,
  isGapStatus,
} from '../../common/campaigns/campaign-rules';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../common/referentials/http';
import { ACTIVE_TRANSFER_STATUSES } from '../../common/transfers/transfer-rules';
import { AssetCondition, AssetStatus } from '../assets/enums/asset.enums';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/enums/audit-action.enum';
import {
  SiteScope,
  SiteScopeService,
} from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { CampaignAccessService } from './campaign-access.service';
import { CampaignsQueryService } from './campaigns-query.service';
import { ApplyGapsDto, ValidateGapDto } from './dto/campaign.dto';
import { InventoryLineStatus } from './enums/inventory.enums';

interface LineRow {
  id: string;
  bienId: string | null;
  codeBien: string | null;
  statutLigne: InventoryLineStatus;
  emplacementConstateId: string | null;
  etatConstate: AssetCondition | null;
  ecartValide: boolean;
  applique: boolean;
}

interface AssetRow {
  id: string;
  statut: AssetStatus;
  etat: AssetCondition;
  emplacementId: string | null;
  supprime: boolean;
}

export interface IgnoredLine {
  ligneId: string;
  codeBien: string | null;
  code: string;
}

export interface ApplyResult {
  /** Lines that modified an asset (one audit row per asset). */
  appliquees: number;
  /** Lines closed without touching any asset (not found, surplus, already aligned). */
  sansEffet: number;
  ignorees: IgnoredLine[];
}

interface Change {
  line: LineRow;
  asset: AssetRow;
  emplacementId: string | null;
  etat: AssetCondition | null;
}

@Injectable()
export class CampaignGapsService {
  private readonly logger = new Logger(CampaignGapsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
    private readonly audit: AuditService,
    private readonly access: CampaignAccessService,
    private readonly reader: CampaignsQueryService,
  ) {}

  /** Validates one gap; idempotent. A line that is not a gap cannot be validated. */
  async validate(
    campaignId: string,
    lineId: string,
    dto: ValidateGapDto,
    actor: AuthenticatedUser,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const campaign = await this.access.lock(
        manager,
        campaignId,
        actor,
        'share',
      );
      this.assertTreatable(campaign.statut);
      const [line] = await manager.query<LineRow[]>(
        `SELECT l.id, l.statut_ligne AS "statutLigne",
                l.ecart_applique_le IS NOT NULL AS applique
         FROM campagnes_inventaire_lignes l
         WHERE l.id = $1 AND l.campagne_id = $2
         FOR UPDATE`,
        [lineId, campaignId],
      );
      if (!line) {
        throw notFound('Ligne introuvable.');
      }
      if (!isGapStatus(line.statutLigne)) {
        throw unprocessable(
          `Une ligne au statut ${line.statutLigne} n’est pas un écart : elle ne se valide pas.`,
          { code: 'PAS_UN_ECART', statutLigne: line.statutLigne },
        );
      }
      if (line.applique) {
        throw conflict(
          'ECART_DEJA_APPLIQUE',
          'L’écart de cette ligne a déjà été appliqué.',
        );
      }
      await manager.query(
        `UPDATE campagnes_inventaire_lignes
         SET ecart_valide = true,
             ecart_valide_par = COALESCE(ecart_valide_par, $2),
             ecart_valide_le = COALESCE(ecart_valide_le, now()),
             commentaire = COALESCE($3, commentaire),
             updated_at = now(), updated_by = $2
         WHERE id = $1`,
        [lineId, actor.userId, dto.commentaire ?? null],
      );
      return this.reader.findLine(campaignId, lineId, manager);
    });
  }

  /**
   * Applies validated gaps in one transaction. A line the system cannot apply safely
   * is ignored and reported; the others go through. Any write error rolls back
   * assets, audit rows and lines together.
   */
  async apply(
    campaignId: string,
    dto: ApplyGapsDto,
    actor: AuthenticatedUser,
  ): Promise<ApplyResult> {
    const scope = await this.scope.getScope(actor.userId);
    const result = await this.dataSource.transaction(async (manager) => {
      const campaign = await this.access.lock(
        manager,
        campaignId,
        actor,
        'share',
      );
      this.assertTreatable(campaign.statut);
      const lines = await this.selectLines(manager, campaignId, dto.ligneIds);

      const ignored: IgnoredLine[] = [];
      const candidates: LineRow[] = [];
      for (const line of lines) {
        if (line.applique) {
          ignored.push(ignore(line, 'ECART_DEJA_APPLIQUE'));
        } else {
          candidates.push(line);
        }
      }

      const effectless = candidates.filter((line) =>
        isEffectlessGap(line.statutLigne),
      );
      const operational = candidates.filter(
        (line) => !isEffectlessGap(line.statutLigne),
      );
      const { changes, noChange } = await this.plan(
        manager,
        operational,
        scope,
        ignored,
      );

      await this.writeAssets(manager, changes, actor);
      for (const change of changes) {
        await this.audit.record(manager, {
          bienId: change.asset.id,
          action: AuditAction.INVENTAIRE,
          before: {
            emplacementId: change.asset.emplacementId,
            etat: change.asset.etat,
          },
          after: {
            emplacementId: change.emplacementId ?? change.asset.emplacementId,
            etat: change.etat ?? change.asset.etat,
          },
          referenceExterne: campaignId,
        });
      }
      const closed = [
        ...changes.map((change) => change.line.id),
        ...effectless.map((line) => line.id),
        ...noChange.map((line) => line.id),
      ];
      if (closed.length > 0) {
        await manager.query(
          `UPDATE campagnes_inventaire_lignes
           SET ecart_applique_par = $2, ecart_applique_le = now(),
               updated_at = now(), updated_by = $2
           WHERE id = ANY($1::uuid[])`,
          [closed, actor.userId],
        );
      }
      return {
        appliquees: changes.length,
        sansEffet: effectless.length + noChange.length,
        ignorees: ignored,
      };
    });
    this.logger.log({
      msg: 'Écarts d’inventaire appliqués',
      userId: actor.userId,
      campagneId: campaignId,
      appliquees: result.appliquees,
      sansEffet: result.sansEffet,
      ignorees: result.ignorees.length,
    });
    return result;
  }

  // ------------------------------------------------------------ helpers

  private assertTreatable(statut: Parameters<typeof canTreatGaps>[0]): void {
    if (!canTreatGaps(statut)) {
      throw conflict(
        'TRANSITION_INVALIDE',
        `Les écarts ne se traitent que pour une campagne EN_COURS ou CLOTUREE. Statut actuel : ${statut}.`,
        { statutActuel: statut },
      );
    }
  }

  /**
   * Lines to treat, row-locked in a stable order. Without `ligneIds`: every validated
   * and not yet applied gap. With them: each must belong to the campaign (404) and be
   * validated (422, nothing applied).
   */
  private async selectLines(
    manager: EntityManager,
    campaignId: string,
    ids: readonly string[] | undefined,
  ): Promise<LineRow[]> {
    const params: unknown[] = [campaignId];
    let filter: string;
    if (ids) {
      params.push([...ids]);
      filter = `l.id = ANY($2::uuid[])`;
    } else {
      params.push([...GAP_STATUSES]);
      filter = `l.ecart_valide = true AND l.ecart_applique_le IS NULL
                AND l.statut_ligne = ANY($2::varchar[])`;
    }
    const lines = await manager.query<LineRow[]>(
      `/* ecarts-lignes-a-appliquer */
       SELECT l.id, l.bien_id AS "bienId", b.code_bien AS "codeBien",
              l.statut_ligne AS "statutLigne",
              l.emplacement_constate_id AS "emplacementConstateId",
              l.etat_constate AS "etatConstate", l.ecart_valide AS "ecartValide",
              l.ecart_applique_le IS NOT NULL AS applique
       FROM campagnes_inventaire_lignes l
       LEFT JOIN biens_immos b ON b.id = l.bien_id
       WHERE l.campagne_id = $1 AND ${filter}
       ORDER BY l.bien_id NULLS LAST, l.id
       FOR UPDATE OF l`,
      params,
    );
    if (ids) {
      if (lines.length !== ids.length) {
        throw notFound('Ligne introuvable.');
      }
      const notValidated = lines.filter(
        (line) => !line.ecartValide || !isGapStatus(line.statutLigne),
      );
      if (notValidated.length > 0) {
        throw unprocessable(
          'Seuls les écarts validés peuvent être appliqués.',
          {
            code: 'ECART_NON_VALIDE',
            ligneIds: notValidated.map((line) => line.id),
          },
        );
      }
    }
    return lines;
  }

  /**
   * Locks the assets (by id), then sorts each line into: to modify, already aligned
   * (no change left to make) or ignored with the reason.
   */
  private async plan(
    manager: EntityManager,
    lines: readonly LineRow[],
    scope: SiteScope,
    ignored: IgnoredLine[],
  ): Promise<{ changes: Change[]; noChange: LineRow[] }> {
    if (lines.length === 0) {
      return { changes: [], noChange: [] };
    }
    const assetIds = [
      ...new Set(lines.flatMap((line) => line.bienId ?? [])),
    ].sort();
    const assets = new Map(
      (
        await manager.query<AssetRow[]>(
          `/* ecarts-biens */
           SELECT b.id, b.statut, b.etat, b.emplacement_id AS "emplacementId",
                  b.deleted_at IS NOT NULL AS supprime
           FROM biens_immos b
           WHERE b.id = ANY($1::uuid[])
           ORDER BY b.id
           FOR UPDATE`,
          [assetIds],
        )
      ).map((row) => [row.id, row]),
    );
    const inTransfer = new Set(
      (
        await manager.query<{ bienId: string }[]>(
          `/* ecarts-transferts-actifs */
           SELECT DISTINCT tl.bien_id AS "bienId"
           FROM transferts_biens_lignes tl
           INNER JOIN transferts_biens t ON t.id = tl.transfert_id
             AND t.deleted_at IS NULL AND t.statut = ANY($2::varchar[])
           WHERE tl.bien_id = ANY($1::uuid[])`,
          [assetIds, [...ACTIVE_TRANSFER_STATUSES]],
        )
      ).map((row) => row.bienId),
    );
    const placeIds = [
      ...new Set(lines.flatMap((line) => line.emplacementConstateId ?? [])),
    ];
    const places = new Map(
      (
        await manager.query<{ id: string; siteId: string }[]>(
          `/* ecarts-emplacements */
           SELECT e.id, l.site_id AS "siteId"
           FROM emplacements e
           INNER JOIN zones z ON z.id = e.zone_id AND z.deleted_at IS NULL
           INNER JOIN localisations l ON l.id = z.localisation_id AND l.deleted_at IS NULL
           INNER JOIN sites s ON s.id = l.site_id AND s.deleted_at IS NULL
           WHERE e.id = ANY($1::uuid[]) AND e.deleted_at IS NULL`,
          [placeIds],
        )
      ).map((row) => [row.id, row.siteId]),
    );

    const changes: Change[] = [];
    const noChange: LineRow[] = [];
    for (const line of lines) {
      const asset = line.bienId ? assets.get(line.bienId) : undefined;
      if (!asset || asset.supprime) {
        ignored.push(ignore(line, 'BIEN_INDISPONIBLE'));
        continue;
      }
      if (isTerminalStatus(asset.statut)) {
        ignored.push(ignore(line, 'BIEN_SORTI'));
        continue;
      }
      if (inTransfer.has(asset.id)) {
        ignored.push(ignore(line, 'BIEN_DANS_TRANSFERT_ACTIF'));
        continue;
      }
      const wanted = line.emplacementConstateId;
      if (
        line.statutLigne === InventoryLineStatus.DEPLACE &&
        wanted !== null &&
        wanted !== asset.emplacementId
      ) {
        const siteId = places.get(wanted);
        if (
          siteId === undefined ||
          (!scope.tous && !scope.siteIds.includes(siteId))
        ) {
          ignored.push(ignore(line, 'EMPLACEMENT_INDISPONIBLE'));
          continue;
        }
      }
      const delta = gapChanges(line, asset);
      if (!gapHasEffect(delta)) {
        noChange.push(line);
        continue;
      }
      changes.push({
        line,
        asset,
        emplacementId: delta.emplacementId,
        etat: delta.etat,
      });
    }
    return { changes, noChange };
  }

  /** One UPDATE for every modified asset; the audit trail is written by the caller. */
  private async writeAssets(
    manager: EntityManager,
    changes: readonly Change[],
    actor: AuthenticatedUser,
  ): Promise<void> {
    if (changes.length === 0) {
      return;
    }
    await manager.query(
      `/* ecarts-maj-biens */
       UPDATE biens_immos b
       SET emplacement_id = COALESCE(v.emplacement, b.emplacement_id),
           etat = COALESCE(v.etat, b.etat),
           version = b.version + 1,
           updated_at = now(),
           updated_by = $1
       FROM unnest($2::uuid[], $3::uuid[], $4::varchar[]) AS v(id, emplacement, etat)
       WHERE b.id = v.id`,
      [
        actor.userId,
        changes.map((change) => change.asset.id),
        changes.map((change) => change.emplacementId),
        changes.map((change) => change.etat),
      ],
    );
  }
}

function ignore(line: LineRow, code: string): IgnoredLine {
  return { ligneId: line.id, codeBien: line.codeBien, code };
}
