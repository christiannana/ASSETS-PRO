import { createHash } from 'node:crypto';
import {
  HttpStatus,
  Injectable,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { isTerminalStatus } from '../../common/assets/asset-rules';
import {
  AgentAssignment,
  canScan,
  computeLineStatus,
  scanAccess,
} from '../../common/campaigns/campaign-rules';
import { detectFileType } from '../../common/files/file-signature';
import { guardViolationToException } from '../../common/errors/guard-violation';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../common/referentials/http';
import {
  SiteScope,
  SiteScopeService,
} from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { AssetCondition, AssetStatus } from '../assets/enums/asset.enums';
import { BarcodesService } from '../barcodes/barcodes.service';
import {
  DOCUMENT_LINKS,
  DocumentsService,
} from '../documents/documents.service';
import { DocumentType } from '../documents/enums/document-type.enum';
import { SETTING_KEYS } from '../settings/setting-keys';
import { SettingsService } from '../settings/settings.service';
import { CampaignAccessService } from './campaign-access.service';
import { BatchScanDto, MAX_BATCH_SCANS, ScanDto } from './dto/campaign.dto';
import { InventoryCampaign } from './entities/inventory-campaign.entity';
import { CampaignRole, InventoryLineStatus } from './enums/inventory.enums';

export interface UploadedPhoto {
  originalname: string;
  buffer: Buffer;
}

interface AssetRow {
  id: string;
  codeBien: string;
  designation: string;
  statut: AssetStatus;
  etat: AssetCondition;
  emplacementId: string | null;
  emplacementCode: string | null;
  emplacementNom: string | null;
}

interface PlaceRow {
  id: string;
  zoneId: string;
  siteId: string;
}

interface LineRow {
  id: string;
  bienId: string | null;
  codeScanne: string;
  statutLigne: InventoryLineStatus;
  scanneLe: Date;
  emplacementConstateId: string;
  etatConstate: AssetCondition | null;
  photoDocumentId: string | null;
}

interface ItemError {
  status: HttpStatus.FORBIDDEN | HttpStatus.NOT_FOUND | HttpStatus.CONFLICT;
  code: string;
  message: string;
}

interface Prepared {
  index: number;
  input: ScanDto;
  code: string;
  error?: ItemError;
  asset?: AssetRow;
  status?: InventoryLineStatus;
  warnings: string[];
  /** True when a later scan of the same line, in the same request, replaced it. */
  superseded?: boolean;
  /** Identity of the line this scan lands on: the asset, or the unknown code. */
  key?: string;
}

interface ScanContext {
  campaign: InventoryCampaign;
  scope: SiteScope;
  unrestricted: boolean;
  assignments: AgentAssignment[];
}

const SUPERSEDED = 'REMPLACE_PAR_UN_SCAN_PLUS_RECENT';

/**
 * Hundreds of scans arrive from the field: whatever their number, a request costs a
 * fixed number of queries (codes, places, assets, then one upsert per kind of line).
 */
@Injectable()
export class CampaignScansService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
    private readonly settings: SettingsService,
    private readonly barcodes: BarcodesService,
    private readonly documents: DocumentsService,
    private readonly access: CampaignAccessService,
  ) {}

  async scan(
    campaignId: string,
    dto: ScanDto,
    photo: UploadedPhoto | undefined,
    actor: AuthenticatedUser,
  ) {
    if (photo) {
      const kind = detectFileType(photo.buffer);
      if (kind !== 'jpg' && kind !== 'png') {
        throw new UnsupportedMediaTypeException(
          'La photo doit être une image JPEG ou PNG.',
        );
      }
    }
    const maxMo = photo
      ? await this.settings.getPositiveNumber(
          SETTING_KEYS.TAILLE_MAX_UPLOAD_MO,
          20,
        )
      : 0;
    return this.dataSource.transaction(async (manager) => {
      const context = await this.context(manager, campaignId, actor);
      const [item] = await this.prepare(manager, context, [dto]);
      if (item.error) {
        throw toException(item.error);
      }
      const photoId = photo
        ? await this.storePhoto(
            manager,
            campaignId,
            photo,
            actor,
            maxMo * 1024 * 1024,
          )
        : null;
      const rows = await this.persist(
        manager,
        campaignId,
        [item],
        photoId,
        actor,
      );
      const result = this.toResult(item, rows);
      if (!result.ok) {
        throw toException(result.error);
      }
      return {
        ligne: result.ligne,
        bien: result.bien,
        avertissements: result.avertissements,
      };
    });
  }

  async batch(campaignId: string, dto: BatchScanDto, actor: AuthenticatedUser) {
    // 422 rather than the 400 of a malformed body: the shape is valid, the size is not.
    if (dto.scans.length > MAX_BATCH_SCANS) {
      throw unprocessable(
        `Un lot ne peut pas dépasser ${MAX_BATCH_SCANS} scans.`,
        { code: 'LOT_TROP_VOLUMINEUX', maximum: MAX_BATCH_SCANS },
      );
    }
    return this.dataSource.transaction(async (manager) => {
      const context = await this.context(manager, campaignId, actor);
      const items = await this.prepare(manager, context, dto.scans);
      const rows = await this.persist(manager, campaignId, items, null, actor);
      const resultats = items.map((item) => {
        const result = this.toResult(item, rows);
        return result.ok
          ? {
              index: item.index,
              ok: true as const,
              ligne: result.ligne,
              bien: result.bien,
              avertissements: result.avertissements,
            }
          : {
              index: item.index,
              ok: false as const,
              erreur: {
                code: result.error.code,
                message: result.error.message,
              },
            };
      });
      const acceptes = resultats.filter((item) => item.ok).length;
      return { resultats, acceptes, refuses: resultats.length - acceptes };
    });
  }

  // ------------------------------------------------------------- context

  /** Campaign running, user allowed to scan: checked once for the whole request. */
  private async context(
    manager: EntityManager,
    campaignId: string,
    actor: AuthenticatedUser,
  ): Promise<ScanContext> {
    const campaign = await this.access.lock(
      manager,
      campaignId,
      actor,
      'share',
    );
    if (!canScan(campaign.statut)) {
      throw conflict(
        'TRANSITION_INVALIDE',
        `Les scans ne sont acceptés que pour une campagne EN_COURS. Statut actuel : ${campaign.statut}.`,
        { statutActuel: campaign.statut },
      );
    }
    const scope = await this.scope.getScope(actor.userId);
    // Managers of campaigns scan anywhere; anybody else must be assigned.
    const unrestricted =
      actor.isAdmin || actor.permissions.has('campagnes-inventaire:update');
    const assignments = unrestricted
      ? []
      : (
          await manager.query<{ zoneId: string | null; role: CampaignRole }[]>(
            `SELECT zone_id AS "zoneId", role_campagne AS role
             FROM campagnes_agents WHERE campagne_id = $1 AND user_id = $2`,
            [campaignId, actor.userId],
          )
        ).map((row) => ({ zoneId: row.zoneId, roleCampagne: row.role }));
    if (!unrestricted && assignments.length === 0) {
      throw toException({
        status: HttpStatus.FORBIDDEN,
        code: 'AGENT_NON_AFFECTE',
        message: 'Vous n’êtes pas affecté à cette campagne.',
      });
    }
    return { campaign, scope, unrestricted, assignments };
  }

  // ------------------------------------------------------------- prepare

  /** Resolves codes, places and assets in grouped queries, then decides each scan. */
  private async prepare(
    manager: EntityManager,
    context: ScanContext,
    inputs: readonly ScanDto[],
  ): Promise<Prepared[]> {
    const codes = inputs.map((input) => input.codeBarre.trim());
    const resolved = await this.barcodes.resolveAssetIds(
      manager,
      codes,
      context.scope,
    );
    const places = await this.loadPlaces(manager, [
      ...new Set(inputs.map((input) => input.emplacementConstateId)),
    ]);
    const assets = await this.loadAssets(manager, [
      ...new Set([...resolved.values()].flatMap((entry) => entry.bienId ?? [])),
    ]);

    const items = inputs.map((input, index): Prepared => {
      const code = codes[index];
      const warnings: string[] = [];
      const place = places.get(input.emplacementConstateId);
      if (
        !place ||
        (!context.scope.tous && !context.scope.siteIds.includes(place.siteId))
      ) {
        return {
          index,
          input,
          code,
          warnings,
          error: {
            status: HttpStatus.NOT_FOUND,
            code: 'EMPLACEMENT_INTROUVABLE',
            message: 'Emplacement introuvable.',
          },
        };
      }
      const granted = scanAccess(
        context.assignments,
        place.zoneId,
        context.unrestricted,
      );
      if (!granted.allowed) {
        return {
          index,
          input,
          code,
          warnings,
          error: {
            status: HttpStatus.FORBIDDEN,
            code: granted.code,
            message: 'Vous n’êtes pas affecté à la zone de cet emplacement.',
          },
        };
      }
      const entry = resolved.get(code);
      const asset = entry?.bienId ? assets.get(entry.bienId) : undefined;
      if (entry?.codeDesactive) {
        warnings.push('CODE_BARRE_DESACTIVE');
      }
      if (asset && isTerminalStatus(asset.statut)) {
        warnings.push('BIEN_SORTI');
      }
      return {
        index,
        input,
        code,
        asset,
        warnings,
        key: asset ? `bien:${asset.id}` : `code:${code}`,
        status: computeLineStatus({
          known: asset !== undefined,
          currentPlaceId: asset?.emplacementId ?? null,
          constatedPlaceId: input.emplacementConstateId,
          currentCondition: asset?.etat ?? null,
          constatedCondition: input.etatConstate ?? null,
        }),
      };
    });
    return items;
  }

  private async loadPlaces(
    manager: EntityManager,
    ids: readonly string[],
  ): Promise<Map<string, PlaceRow>> {
    const rows = await manager.query<PlaceRow[]>(
      `/* scan-emplacements */
       SELECT e.id, e.zone_id AS "zoneId", l.site_id AS "siteId"
       FROM emplacements e
       INNER JOIN zones z ON z.id = e.zone_id AND z.deleted_at IS NULL
       INNER JOIN localisations l ON l.id = z.localisation_id AND l.deleted_at IS NULL
       INNER JOIN sites s ON s.id = l.site_id AND s.deleted_at IS NULL
       WHERE e.id = ANY($1::uuid[]) AND e.deleted_at IS NULL`,
      [ids],
    );
    return new Map(rows.map((row) => [row.id, row]));
  }

  private async loadAssets(
    manager: EntityManager,
    ids: readonly string[],
  ): Promise<Map<string, AssetRow>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await manager.query<AssetRow[]>(
      `/* scan-biens */
       SELECT b.id, b.code_bien AS "codeBien", b.designation, b.statut, b.etat,
              b.emplacement_id AS "emplacementId",
              e.code AS "emplacementCode", e.nom AS "emplacementNom"
       FROM biens_immos b
       LEFT JOIN emplacements e ON e.id = b.emplacement_id
       WHERE b.id = ANY($1::uuid[]) AND b.deleted_at IS NULL`,
      [ids],
    );
    return new Map(rows.map((row) => [row.id, row]));
  }

  // ------------------------------------------------------------- persist

  /**
   * Upserts the accepted scans: the latest scan of a line wins, in the request as in
   * the database. Lines whose gap was already applied are left untouched (and
   * therefore absent from the result).
   */
  private async persist(
    manager: EntityManager,
    campaignId: string,
    items: readonly Prepared[],
    photoId: string | null,
    actor: AuthenticatedUser,
  ): Promise<Map<string, LineRow>> {
    // Within one request, the last scan of a line wins; the earlier ones report it.
    const winners = new Map<string, Prepared>();
    for (const item of items) {
      if (!item.error && item.key) {
        const previous = winners.get(item.key);
        if (previous) {
          previous.superseded = true;
        }
        winners.set(item.key, item);
      }
    }
    const known = [...winners.values()].filter((item) => item.asset);
    const unknown = [...winners.values()].filter((item) => !item.asset);
    const rows = new Map<string, LineRow>();

    if (known.length > 0) {
      const saved = await manager.query<LineRow[]>(
        `/* scan-lignes-connues */
         INSERT INTO campagnes_inventaire_lignes AS l
           (campagne_id, bien_id, code_scanne, emplacement_theorique_id,
            emplacement_constate_id, etat_constate, statut_ligne, scanne_par,
            scanne_le, commentaire, photo_document_id, created_by, updated_by)
         SELECT $1::uuid, v.bien_id, v.code_scanne, v.theorique, v.constate, v.etat,
                v.statut, $2::uuid, now(), v.commentaire, v.photo, $2::uuid, $2::uuid
         FROM unnest($3::uuid[], $4::text[], $5::uuid[], $6::uuid[], $7::varchar[],
                     $8::varchar[], $9::text[], $10::uuid[])
           AS v(bien_id, code_scanne, theorique, constate, etat, statut, commentaire, photo)
         ON CONFLICT (campagne_id, bien_id) WHERE bien_id IS NOT NULL DO UPDATE SET
           code_scanne = EXCLUDED.code_scanne,
           emplacement_constate_id = EXCLUDED.emplacement_constate_id,
           etat_constate = EXCLUDED.etat_constate,
           ecart_valide = CASE WHEN (l.statut_ligne, l.emplacement_constate_id, l.etat_constate)
             IS NOT DISTINCT FROM (EXCLUDED.statut_ligne, EXCLUDED.emplacement_constate_id, EXCLUDED.etat_constate)
             THEN l.ecart_valide ELSE false END,
           ecart_valide_par = CASE WHEN (l.statut_ligne, l.emplacement_constate_id, l.etat_constate)
             IS NOT DISTINCT FROM (EXCLUDED.statut_ligne, EXCLUDED.emplacement_constate_id, EXCLUDED.etat_constate)
             THEN l.ecart_valide_par ELSE NULL END,
           ecart_valide_le = CASE WHEN (l.statut_ligne, l.emplacement_constate_id, l.etat_constate)
             IS NOT DISTINCT FROM (EXCLUDED.statut_ligne, EXCLUDED.emplacement_constate_id, EXCLUDED.etat_constate)
             THEN l.ecart_valide_le ELSE NULL END,
           statut_ligne = EXCLUDED.statut_ligne,
           scanne_par = EXCLUDED.scanne_par,
           scanne_le = EXCLUDED.scanne_le,
           commentaire = COALESCE(EXCLUDED.commentaire, l.commentaire),
           photo_document_id = COALESCE(EXCLUDED.photo_document_id, l.photo_document_id),
           updated_at = now(),
           updated_by = EXCLUDED.updated_by
         WHERE l.ecart_applique_le IS NULL
         RETURNING l.id, l.bien_id AS "bienId", l.code_scanne AS "codeScanne",
                   l.statut_ligne AS "statutLigne", l.scanne_le AS "scanneLe",
                   l.emplacement_constate_id AS "emplacementConstateId",
                   l.etat_constate AS "etatConstate",
                   l.photo_document_id AS "photoDocumentId"`,
        [
          campaignId,
          actor.userId,
          known.map((item) => item.asset?.id ?? null),
          known.map((item) => item.code),
          known.map((item) => item.asset?.emplacementId ?? null),
          known.map((item) => item.input.emplacementConstateId),
          known.map((item) => item.input.etatConstate ?? null),
          known.map((item) => item.status ?? null),
          known.map((item) => item.input.commentaire ?? null),
          known.map(() => photoId),
        ],
      );
      for (const row of saved) {
        rows.set(`bien:${row.bienId}`, row);
      }
    }

    if (unknown.length > 0) {
      const saved = await manager.query<LineRow[]>(
        `/* scan-lignes-surplus */
         INSERT INTO campagnes_inventaire_lignes AS l
           (campagne_id, code_scanne, emplacement_constate_id, etat_constate,
            statut_ligne, scanne_par, scanne_le, commentaire, photo_document_id,
            created_by, updated_by)
         SELECT $1::uuid, v.code_scanne, v.constate, v.etat, 'SURPLUS'::varchar,
                $2::uuid, now(), v.commentaire, v.photo, $2::uuid, $2::uuid
         FROM unnest($3::text[], $4::uuid[], $5::varchar[], $6::text[], $7::uuid[])
           AS v(code_scanne, constate, etat, commentaire, photo)
         ON CONFLICT (campagne_id, code_scanne) WHERE bien_id IS NULL DO UPDATE SET
           emplacement_constate_id = EXCLUDED.emplacement_constate_id,
           etat_constate = EXCLUDED.etat_constate,
           ecart_valide = CASE WHEN (l.emplacement_constate_id, l.etat_constate)
             IS NOT DISTINCT FROM (EXCLUDED.emplacement_constate_id, EXCLUDED.etat_constate)
             THEN l.ecart_valide ELSE false END,
           ecart_valide_par = CASE WHEN (l.emplacement_constate_id, l.etat_constate)
             IS NOT DISTINCT FROM (EXCLUDED.emplacement_constate_id, EXCLUDED.etat_constate)
             THEN l.ecart_valide_par ELSE NULL END,
           ecart_valide_le = CASE WHEN (l.emplacement_constate_id, l.etat_constate)
             IS NOT DISTINCT FROM (EXCLUDED.emplacement_constate_id, EXCLUDED.etat_constate)
             THEN l.ecart_valide_le ELSE NULL END,
           scanne_par = EXCLUDED.scanne_par,
           scanne_le = EXCLUDED.scanne_le,
           commentaire = COALESCE(EXCLUDED.commentaire, l.commentaire),
           photo_document_id = COALESCE(EXCLUDED.photo_document_id, l.photo_document_id),
           updated_at = now(),
           updated_by = EXCLUDED.updated_by
         WHERE l.ecart_applique_le IS NULL
         RETURNING l.id, l.bien_id AS "bienId", l.code_scanne AS "codeScanne",
                   l.statut_ligne AS "statutLigne", l.scanne_le AS "scanneLe",
                   l.emplacement_constate_id AS "emplacementConstateId",
                   l.etat_constate AS "etatConstate",
                   l.photo_document_id AS "photoDocumentId"`,
        [
          campaignId,
          actor.userId,
          unknown.map((item) => item.code),
          unknown.map((item) => item.input.emplacementConstateId),
          unknown.map((item) => item.input.etatConstate ?? null),
          unknown.map((item) => item.input.commentaire ?? null),
          unknown.map(() => photoId),
        ],
      );
      for (const row of saved) {
        rows.set(`code:${row.codeScanne}`, row);
      }
    }
    return rows;
  }

  private toResult(item: Prepared, rows: Map<string, LineRow>) {
    if (item.error) {
      return { ok: false as const, error: item.error };
    }
    const row = item.key ? rows.get(item.key) : undefined;
    if (!row) {
      return {
        ok: false as const,
        error: {
          status: HttpStatus.CONFLICT,
          code: 'ECART_DEJA_APPLIQUE',
          message:
            'L’écart de cette ligne a déjà été appliqué : elle ne peut plus être scannée.',
        } satisfies ItemError,
      };
    }
    return {
      ok: true as const,
      ligne: {
        id: row.id,
        statutLigne: row.statutLigne,
        scanneLe: row.scanneLe,
        codeScanne: row.codeScanne,
        emplacementConstateId: row.emplacementConstateId,
        etatConstate: row.etatConstate,
        photoDocumentId: row.photoDocumentId,
      },
      bien: item.asset
        ? {
            id: item.asset.id,
            codeBien: item.asset.codeBien,
            designation: item.asset.designation,
            statut: item.asset.statut,
            etatActuel: item.asset.etat,
            emplacementTheorique: item.asset.emplacementId
              ? {
                  id: item.asset.emplacementId,
                  code: item.asset.emplacementCode,
                  nom: item.asset.emplacementNom,
                }
              : null,
          }
        : null,
      avertissements: item.superseded
        ? [...item.warnings, SUPERSEDED]
        : item.warnings,
    };
  }

  // --------------------------------------------------------------- photo

  /** Photo of a scan: a document of the campaign, reused when the file is already there. */
  private async storePhoto(
    manager: EntityManager,
    campaignId: string,
    photo: UploadedPhoto,
    actor: AuthenticatedUser,
    maxBytes: number,
  ): Promise<string> {
    const hash = createHash('sha256').update(photo.buffer).digest('hex');
    const [existing] = await manager.query<{ id: string }[]>(
      `SELECT d.id FROM documents d
       INNER JOIN campagnes_documents cd ON cd.document_id = d.id
       WHERE cd.campagne_id = $1 AND d.hash_sha256 = $2 AND d.deleted_at IS NULL
       LIMIT 1`,
      [campaignId, hash],
    );
    if (existing) {
      return existing.id;
    }
    const document = await this.documents.attach(manager, {
      link: DOCUMENT_LINKS.campagne,
      ownerId: campaignId,
      ownerLabel: 'cette campagne',
      file: { originalName: photo.originalname, buffer: photo.buffer },
      typeDocument: DocumentType.PHOTO,
      description: 'Photo de scan',
      userId: actor.userId,
      maxBytes,
    });
    return document.id;
  }
}

function toException(error: ItemError) {
  switch (error.status) {
    case HttpStatus.NOT_FOUND:
      return notFound(error.message);
    case HttpStatus.FORBIDDEN:
      return guardViolationToException({
        status: HttpStatus.FORBIDDEN,
        code: error.code,
        message: error.message,
      });
    default:
      return conflict(error.code, error.message);
  }
}
