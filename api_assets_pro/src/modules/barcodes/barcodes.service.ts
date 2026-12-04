import { Injectable, NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import bwipjs from 'bwip-js';
import {
  isValidEan13,
  replacementBarcodeValue,
} from '../../common/assets/codes';
import { paginate, parseSort } from '../../common/pagination/pagination.util';
import { conflict, notFound, unprocessable } from '../../common/referentials/http';
import { escapeLikePattern } from '../../database/sql.util';
import { SiteScope } from '../auth/authorization/site-scope.service';
import { assetScopeSql } from '../assets/assets-sql';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/enums/audit-action.enum';
import { renderBarcodeLabels } from './barcode-labels';
import { BarcodesQueryDto } from './dto/barcodes-query.dto';
import { Barcode } from './entities/barcode.entity';
import { BarcodeType } from './enums/barcode-type.enum';

export interface BarcodeLookupOptions {
  ignoreScope?: boolean;
}

/** Outcome of `resolveAssetIds` for one scanned value. */
export interface ResolvedCode {
  /** Null when the value is unknown (or not visible to the caller). */
  bienId: string | null;
  codeBien: string | null;
  /** True when the value is a barcode that was deactivated. */
  codeDesactive: boolean;
}

const UNKNOWN_CODE: ResolvedCode = {
  bienId: null,
  codeBien: null,
  codeDesactive: false,
};

interface ResolvedRow {
  valeur: string;
  actif: boolean;
  bienId: string;
  codeBien: string;
  bienSupprime: Date | null;
  siteId: string | null;
}

@Injectable()
export class BarcodesService {
  constructor(private readonly audit: AuditService) {}

  async issueInTransaction(
    manager: EntityManager,
    input: {
      bienId: string;
      codeBien: string;
      type: BarcodeType;
      valeur?: string;
      remplacer?: boolean;
    },
  ): Promise<Barcode> {
    const existing = await manager.find(Barcode, {
      where: { bienId: input.bienId },
    });
    const active = existing.find(
      (barcode) => barcode.actif && !barcode.deletedAt,
    );
    if (input.type === BarcodeType.EAN13) {
      if (!input.valeur || !isValidEan13(input.valeur)) {
        throw unprocessable(
          'Un code EAN-13 doit comporter 13 chiffres et une clé de contrôle valide.',
        );
      }
      if (active && !input.remplacer) {
        throw conflict(
          'CODE_BARRE_DEJA_ACTIF',
          'Ce bien a déjà un code-barres actif.',
        );
      }
      return this.persist(
        manager,
        input.bienId,
        input.valeur,
        BarcodeType.EAN13,
        active,
      );
    }
    if (active && !input.remplacer) {
      throw conflict(
        'CODE_BARRE_DEJA_ACTIF',
        'Ce bien a déjà un code-barres actif. Passez remplacer=true pour en émettre un nouveau.',
      );
    }
    const valeur = active
      ? replacementBarcodeValue(
          input.codeBien,
          existing.filter((barcode) => !barcode.deletedAt).length,
        )
      : input.codeBien;
    return this.persist(manager, input.bienId, valeur, input.type, active);
  }

  async findByBarcodeValue(
    manager: EntityManager,
    valeur: string,
    scope: SiteScope,
    options: BarcodeLookupOptions = {},
  ): Promise<Record<string, unknown>> {
    const barcode = await this.lookup(manager, valeur, true);
    if (barcode) {
      return this.visibleBarcode(barcode, scope, options.ignoreScope === true);
    }
    const byCode = await this.lookup(manager, valeur, false);
    if (
      !byCode ||
      !this.inScope(byCode.siteId, scope, options.ignoreScope === true)
    ) {
      return unknownBarcode();
    }
    return this.toScan(byCode);
  }

  /**
   * Same resolution as `findByBarcodeValue`, for many values in two queries: a barcode
   * value (active or not) first, then the asset code, case-insensitively. A value that
   * matches nothing, a deleted asset or an asset outside `scope` is « unknown », and an
   * unknown value never falls back to the asset code. A deactivated barcode still
   * resolves its asset (the caller decides what to do with the flag).
   */
  async resolveAssetIds(
    manager: EntityManager,
    values: readonly string[],
    scope: SiteScope,
  ): Promise<Map<string, ResolvedCode>> {
    const distinct = [...new Set(values)];
    const resolved = new Map<string, ResolvedCode>();
    if (distinct.length === 0) {
      return resolved;
    }
    const byBarcode = await manager.query<ResolvedRow[]>(
      `/* codes-resolution-barres */
       SELECT cb.valeur AS "valeur", cb.actif AS "actif", b.id AS "bienId",
              b.code_bien AS "codeBien", b.deleted_at AS "bienSupprime",
              z.site_id AS "siteId"
       FROM codes_barres cb
       INNER JOIN biens_immos b ON b.id = cb.bien_id
       LEFT JOIN emplacements e ON e.id = b.emplacement_id
       LEFT JOIN zones z ON z.id = e.zone_id
       WHERE cb.deleted_at IS NULL AND cb.valeur = ANY($1::text[])`,
      [distinct],
    );
    for (const row of byBarcode) {
      resolved.set(
        row.valeur,
        row.bienSupprime || !this.inScope(row.siteId, scope, false)
          ? UNKNOWN_CODE
          : {
              bienId: row.bienId,
              codeBien: row.codeBien,
              codeDesactive: row.actif === false,
            },
      );
    }
    const remaining = distinct.filter((value) => !resolved.has(value));
    if (remaining.length > 0) {
      const byCode = await manager.query<ResolvedRow[]>(
        `/* codes-resolution-codes-bien */
         SELECT lower(b.code_bien) AS "valeur", true AS "actif", b.id AS "bienId",
                b.code_bien AS "codeBien", b.deleted_at AS "bienSupprime",
                z.site_id AS "siteId"
         FROM biens_immos b
         LEFT JOIN emplacements e ON e.id = b.emplacement_id
         LEFT JOIN zones z ON z.id = e.zone_id
         WHERE b.deleted_at IS NULL AND lower(b.code_bien) = ANY($1::text[])`,
        [remaining.map((value) => value.toLowerCase())],
      );
      const found = new Map(byCode.map((row) => [row.valeur, row]));
      for (const value of remaining) {
        const row = found.get(value.toLowerCase());
        resolved.set(
          value,
          !row || !this.inScope(row.siteId, scope, false)
            ? UNKNOWN_CODE
            : {
                bienId: row.bienId,
                codeBien: row.codeBien,
                codeDesactive: false,
              },
        );
      }
    }
    return resolved;
  }

  private async lookup(
    manager: EntityManager,
    valeur: string,
    byBarcode: boolean,
  ): Promise<ScanRow | undefined> {
    const where = byBarcode
      ? 'cb.deleted_at IS NULL AND cb.valeur = $1'
      : 'b.deleted_at IS NULL AND lower(b.code_bien) = lower($1)';
    const [row] = await manager.query<ScanRow[]>(
      `/* scan-bien */
       SELECT b.id, b.code_bien AS "codeBien", b.designation, b.etat, b.statut,
              b.deleted_at AS "bienSupprime",
              s.id AS "siteId", s.code AS "siteCode", s.nom AS "siteNom",
              z.id AS "zoneId", z.code AS "zoneCode", z.nom AS "zoneNom",
              e.id AS "emplacementId", e.code AS "emplacementCode", e.nom AS "emplacementNom",
              sv.id AS "serviceId", sv.code AS "serviceCode", sv.nom AS "serviceNom",
              cb.valeur AS "codeBarre", cb.type AS "codeBarreType", cb.actif AS "codeActif"
       FROM biens_immos b
       LEFT JOIN emplacements e ON e.id = b.emplacement_id
       LEFT JOIN zones z ON z.id = e.zone_id
       LEFT JOIN sites s ON s.id = z.site_id
       LEFT JOIN services sv ON sv.id = b.service_id
       LEFT JOIN codes_barres cb
         ON cb.bien_id = b.id AND cb.deleted_at IS NULL
         ${byBarcode ? 'AND cb.valeur = $1' : 'AND cb.actif = true'}
       WHERE ${where}
       LIMIT 1`,
      [valeur],
    );
    return row;
  }

  private visibleBarcode(
    hit: ScanRow,
    scope: SiteScope,
    ignoreScope: boolean,
  ): Record<string, unknown> {
    if (hit.bienSupprime || !this.inScope(hit.siteId, scope, ignoreScope)) {
      return unknownBarcode();
    }
    if (!hit.codeActif) {
      throw conflict(
        'CODE_BARRE_DESACTIVE',
        'Ce code-barres a été désactivé.',
        {
          codeBien: hit.codeBien,
        },
      );
    }
    return this.toScan(hit);
  }

  private toScan(row: ScanRow): Record<string, unknown> {
    return {
      id: row.id,
      codeBien: row.codeBien,
      designation: row.designation,
      etat: row.etat,
      statut: row.statut,
      service: row.serviceId
        ? { id: row.serviceId, code: row.serviceCode, nom: row.serviceNom }
        : null,
      emplacement: row.emplacementId
        ? {
            site: { id: row.siteId, code: row.siteCode, nom: row.siteNom },
            zone: { id: row.zoneId, code: row.zoneCode, nom: row.zoneNom },
            emplacement: {
              id: row.emplacementId,
              code: row.emplacementCode,
              nom: row.emplacementNom,
            },
          }
        : null,
      codeBarre: row.codeBarre
        ? { valeur: row.codeBarre, type: row.codeBarreType }
        : null,
    };
  }

  private inScope(
    siteId: string | null,
    scope: SiteScope,
    ignoreScope: boolean,
  ): boolean {
    if (ignoreScope || scope.tous) {
      return true;
    }
    return siteId !== null && scope.siteIds.includes(siteId);
  }

  private async persist(
    manager: EntityManager,
    bienId: string,
    valeur: string,
    type: BarcodeType,
    active: Barcode | undefined,
  ): Promise<Barcode> {
    if (active) {
      await manager.update(
        Barcode,
        { id: active.id },
        {
          actif: false,
          desactiveLe: new Date(),
          motifDesactivation: 'Remplacement',
        },
      );
    }
    const inserted = await manager.insert(Barcode, {
      bienId,
      valeur,
      type,
      actif: true,
      genereLe: new Date(),
    });
    const id = (inserted.identifiers[0] as { id: string }).id;
    await this.audit.record(manager, {
      bienId,
      action: AuditAction.GENERATION_CODE_BARRE,
      before: active ? { codeBarreActif: active.valeur } : null,
      after: { codeBarreActif: valeur, typeCodeBarre: type },
    });
    return manager.findOneByOrFail(Barcode, { id });
  }

  async findAll(
    manager: EntityManager,
    query: BarcodesQueryDto,
    scope: SiteScope,
  ) {
    const params: unknown[] = [];
    const where = ['cb.deleted_at IS NULL', 'b.deleted_at IS NULL'];
    const scopeClause = assetScopeSql(scope, params);
    if (query.actif !== undefined) {
      params.push(query.actif);
      where.push(`cb.actif = $${params.length}`);
    }
    if (query.search) {
      params.push(`%${escapeLikePattern(query.search)}%`);
      where.push(
        `(cb.valeur ILIKE $${params.length} OR b.code_bien ILIKE $${params.length} OR b.designation ILIKE $${params.length})`,
      );
    }
    const from = `
      FROM codes_barres cb
      INNER JOIN biens_immos b ON b.id = cb.bien_id
      INNER JOIN emplacements e ON e.id = b.emplacement_id
      INNER JOIN zones z ON z.id = e.zone_id
      INNER JOIN sites s ON s.id = z.site_id
    `;
    const whereSql = `WHERE ${where.join(' AND ')} ${scopeClause}`;
    const [{ total }] = await manager.query<{ total: string }[]>(
      `SELECT count(*)::int AS total ${from} ${whereSql}`,
      params,
    );
    const sort = parseSort(
      query.sort,
      {
        valeur: 'cb.valeur',
        type: 'cb.type',
        actif: 'cb.actif',
        codeBien: 'b.code_bien',
        genereLe: 'cb.genere_le',
      },
      [{ column: 'cb.genere_le', direction: 'DESC' }],
    );
    const order = sort.map((item) => `${item.column} ${item.direction}`).join(', ');
    const page = query.page;
    const limit = query.limit;
    const dataParams = [...params, limit, (page - 1) * limit];
    const rows = await manager.query<BarcodeListRow[]>(
      `SELECT cb.id, cb.valeur, cb.type, cb.actif,
              cb.genere_le AS "genereLe", cb.desactive_le AS "desactiveLe",
              b.id AS "bienId", b.code_bien AS "codeBien", b.designation
       ${from}
       ${whereSql}
       ORDER BY ${order}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      dataParams,
    );
    return paginate(
      rows.map((row) => ({
        id: row.id,
        valeur: row.valeur,
        type: row.type,
        actif: row.actif,
        genereLe: row.genereLe,
        desactiveLe: row.desactiveLe,
        bien: {
          id: row.bienId,
          codeBien: row.codeBien,
          designation: row.designation,
        },
      })),
      Number(total),
      { page, limit },
    );
  }

  async labels(manager: EntityManager, ids: string[], scope: SiteScope): Promise<Buffer> {
    const params: unknown[] = [ids];
    const scopeClause = assetScopeSql(scope, params);
    const rows = await manager.query<BarcodeLabelRow[]>(
      `SELECT cb.id, cb.valeur, cb.type, cb.actif,
              b.code_bien AS "codeBien", b.designation
       FROM codes_barres cb
       INNER JOIN biens_immos b ON b.id = cb.bien_id AND b.deleted_at IS NULL
       INNER JOIN emplacements e ON e.id = b.emplacement_id
       INNER JOIN zones z ON z.id = e.zone_id
       INNER JOIN sites s ON s.id = z.site_id
       WHERE cb.deleted_at IS NULL AND cb.id = ANY($1::uuid[])
       ${scopeClause}`,
      params,
    );
    const byId = new Map(rows.map((row) => [row.id, row]));
    const ordered: BarcodeLabelRow[] = [];
    for (const id of ids) {
      const row = byId.get(id);
      if (!row) {
        throw notFound('Certains codes-barres sont introuvables.');
      }
      ordered.push(row);
    }
    return renderBarcodeLabels(ordered);
  }

  async render(
    manager: EntityManager,
    id: string,
    format: 'png' | 'svg',
    scope: SiteScope,
  ): Promise<{ body: Buffer | string; type: string }> {
    const [row] = await manager.query<
      { valeur: string; type: BarcodeType; siteId: string | null }[]
    >(
      `SELECT cb.valeur, cb.type, s.id AS "siteId"
       FROM codes_barres cb
       INNER JOIN biens_immos b ON b.id = cb.bien_id AND b.deleted_at IS NULL
       LEFT JOIN emplacements e ON e.id = b.emplacement_id
       LEFT JOIN zones z ON z.id = e.zone_id
       LEFT JOIN sites s ON s.id = z.site_id
       WHERE cb.id = $1 AND cb.deleted_at IS NULL`,
      [id],
    );
    if (!row || !this.inScope(row.siteId, scope, false)) {
      return unknownBarcode();
    }
    const bcid =
      row.type === BarcodeType.QR
        ? 'qrcode'
        : row.type === BarcodeType.EAN13
          ? 'ean13'
          : 'code128';
    if (format === 'svg') {
      const svg = bwipjs.toSVG({ bcid, text: row.valeur, scale: 3 });
      return { body: svg, type: 'image/svg+xml' };
    }
    const png = await bwipjs.toBuffer({ bcid, text: row.valeur, scale: 3 });
    return { body: png, type: 'image/png' };
  }
}

function unknownBarcode(): never {
  throw new NotFoundException({
    message: 'Code-barres inconnu.',
    details: { code: 'CODE_BARRE_INCONNU' },
  });
}

interface BarcodeLabelRow {
  id: string;
  valeur: string;
  type: BarcodeType;
  actif: boolean;
  codeBien: string;
  designation: string;
}

interface BarcodeListRow {
  id: string;
  valeur: string;
  type: BarcodeType;
  actif: boolean;
  genereLe: Date;
  desactiveLe: Date | null;
  bienId: string;
  codeBien: string;
  designation: string;
}

interface ScanRow {
  id: string;
  codeBien: string;
  designation: string;
  etat: string;
  statut: string;
  bienSupprime: Date | null;
  siteId: string | null;
  siteCode: string | null;
  siteNom: string | null;
  zoneId: string | null;
  zoneCode: string | null;
  zoneNom: string | null;
  emplacementId: string | null;
  emplacementCode: string | null;
  emplacementNom: string | null;
  serviceId: string | null;
  serviceCode: string | null;
  serviceNom: string | null;
  codeBarre: string | null;
  codeBarreType: string | null;
  codeActif: boolean | null;
}
