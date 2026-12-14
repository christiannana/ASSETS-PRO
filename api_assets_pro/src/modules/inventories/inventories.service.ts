import { ForbiddenException, Injectable, UnsupportedMediaTypeException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { FirebasePhotoService } from '../../common/firebase/firebase-photo.service';
import { isTerminalStatus } from '../../common/assets/asset-rules';
import { detectFileType } from '../../common/files/file-signature';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../common/referentials/http';
import { escapeLikePattern } from '../../database/sql.util';
import { AssetCondition, AssetStatus } from '../assets/enums/asset.enums';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/enums/audit-action.enum';
import { SiteScopeService } from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { BarcodesService } from '../barcodes/barcodes.service';
import { CreateInventoryDto, InventoriesQueryDto, UpdateInventoryDto } from './dto/inventory.dto';
import { Inventory } from './entities/inventory.entity';

export interface InventoryView {
  id: string;
  bienId: string;
  codeBien: string;
  designation: string;
  etatConstate: AssetCondition;
  emplacementConstateId: string;
  commentaire: string | null;
  photoDocumentId: string | null;
  urlPhoto: string | null;
  constateLe: Date;
  utilisateurId: string;
  ficheModifiee: boolean;
}

export interface InventoryBatchLine {
  index: number;
  codeBarre: string | null;
  bienId: string | null;
  statut: 'ENREGISTRE' | 'IGNORE';
  code: string | null;
  inventaire: InventoryView | null;
}

interface AssetRow {
  id: string;
  codeBien: string;
  designation: string;
  etat: AssetCondition;
  statut: AssetStatus;
  emplacementId: string | null;
  urlPhoto: string | null;
  version: number;
  siteId: string | null;
}

export interface UploadedPhoto {
  originalname: string;
  buffer: Buffer;
}

const PLACE_JOINS = `
  INNER JOIN emplacements e ON e.id = b.emplacement_id
  INNER JOIN zones z ON z.id = e.zone_id
  INNER JOIN sites s ON s.id = z.site_id`;

@Injectable()
export class InventoriesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
    private readonly barcodes: BarcodesService,
    private readonly audit: AuditService,
    private readonly photos: FirebasePhotoService,
  ) {}

  async create(
    dto: CreateInventoryDto,
    photo: UploadedPhoto | undefined,
    actor: AuthenticatedUser,
  ): Promise<InventoryView> {
    this.assertTarget(dto);
    if (photo) {
      this.assertPhoto(photo.buffer);
    }
    const uploaded: { path: string | null } = { path: null };
    try {
      return await this.dataSource.transaction(async (manager) => {
        const asset = await this.resolveOne(manager, dto, actor);
        return this.record(manager, asset, dto, photo, actor, uploaded);
      });
    } catch (error) {
      await this.discardUploaded(uploaded.path);
      const code = errorCode(error);
      if (code === 'BIEN_INTROUVABLE') {
        throw notFound('Bien introuvable.');
      }
      if (code === 'EMPLACEMENT_INTROUVABLE') {
        throw notFound('Emplacement introuvable.');
      }
      throw error;
    }
  }

  async update(
    id: string,
    dto: UpdateInventoryDto,
    photo: UploadedPhoto | undefined,
    actor: AuthenticatedUser,
  ): Promise<InventoryView> {
    if (photo) {
      this.assertPhoto(photo.buffer);
    }
    const uploaded: { path: string | null } = { path: null };
    try {
      const current = await this.dataSource.transaction((manager) =>
        this.ownedInventory(manager, id),
      );
      const canEditAny =
        actor.isAdmin || actor.permissions.has('biens:update');
      if (current.utilisateurId !== actor.userId && !canEditAny) {
        throw new ForbiddenException(
          'Vous ne pouvez modifier que vos propres constats.',
        );
      }
      let photoUrl = current.urlPhoto;
      if (photo) {
        const stored = await this.photos.upload(current.bienId, photo.buffer);
        uploaded.path = stored.path;
        photoUrl = stored.url;
      }
      return await this.dataSource.transaction(async (manager) => {
        const asset = await this.visibleAsset(manager, current.bienId, actor);
        await this.assertPlace(manager, dto.emplacementConstateId, actor);
        await manager.update(Inventory, id, {
          etatConstate: dto.etatConstate,
          emplacementConstateId: dto.emplacementConstateId,
          commentaire: dto.commentaire ?? null,
          urlPhoto: photoUrl,
          updatedBy: actor.userId,
        });
        const [latest] = await manager.query<{ id: string }[]>(
          `SELECT id
           FROM inventaires
           WHERE bien_id = $1
           ORDER BY constate_le DESC, created_at DESC
           LIMIT 1`,
          [asset.id],
        );
        if (latest?.id === id) {
          await this.syncAsset(
            manager,
            asset,
            dto,
            photo ? photoUrl : null,
            actor,
          );
        }
        return {
          id,
          bienId: asset.id,
          codeBien: asset.codeBien,
          designation: asset.designation,
          etatConstate: dto.etatConstate,
          emplacementConstateId: dto.emplacementConstateId,
          commentaire: dto.commentaire ?? null,
          photoDocumentId: null,
          urlPhoto: photoUrl,
          constateLe: current.constateLe,
          utilisateurId: current.utilisateurId,
          ficheModifiee: latest?.id === id,
        };
      });
    } catch (error) {
      await this.discardUploaded(uploaded.path);
      const code = errorCode(error);
      if (code === 'BIEN_INTROUVABLE') {
        throw notFound('Bien introuvable.');
      }
      if (code === 'EMPLACEMENT_INTROUVABLE') {
        throw notFound('Emplacement introuvable.');
      }
      throw error;
    }
  }

  async createBatch(
    scans: readonly CreateInventoryDto[],
    actor: AuthenticatedUser,
  ): Promise<{ resultats: InventoryBatchLine[] }> {
    for (const scan of scans) {
      this.assertTarget(scan);
    }
    return this.dataSource.transaction(async (manager) => {
      const resultats: InventoryBatchLine[] = [];
      for (const [index, scan] of scans.entries()) {
        try {
          const asset = await this.resolveOne(manager, scan, actor);
          const inventaire = await this.record(
            manager,
            asset,
            scan,
            undefined,
            actor,
            { path: null },
          );
          resultats.push({
            index,
            codeBarre: scan.codeBarre ?? null,
            bienId: inventaire.bienId,
            statut: 'ENREGISTRE',
            code: null,
            inventaire,
          });
        } catch (error) {
          const code = errorCode(error);
          if (!code) {
            throw error;
          }
          resultats.push({
            index,
            codeBarre: scan.codeBarre ?? null,
            bienId: scan.bienId ?? null,
            statut: 'IGNORE',
            code,
            inventaire: null,
          });
        }
      }
      return { resultats };
    });
  }

  async findAll(query: InventoriesQueryDto, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [];
    const where = ['1 = 1'];
    if (!scope.tous) {
      if (scope.siteIds.length === 0) {
        where.push('1 = 0');
      } else {
        params.push([...scope.siteIds]);
        where.push(`s.id = ANY($${params.length}::uuid[])`);
      }
    }
    if (query.bienId) {
      params.push(query.bienId);
      where.push(`i.bien_id = $${params.length}`);
    }
    if (query.utilisateurId) {
      params.push(query.utilisateurId);
      where.push(`i.utilisateur_id = $${params.length}`);
    }
    if (query.siteId) {
      params.push(query.siteId);
      where.push(`s.id = $${params.length}`);
    }
    if (query.du) {
      params.push(query.du);
      where.push(`i.constate_le >= $${params.length}::date`);
    }
    if (query.au) {
      params.push(query.au);
      where.push(
        `i.constate_le < ($${params.length}::date + interval '1 day')`,
      );
    }
    if (query.search) {
      params.push(`%${escapeLikePattern(query.search)}%`);
      where.push(
        `(b.code_bien ILIKE $${params.length} ESCAPE '\\' OR b.designation ILIKE $${params.length} ESCAPE '\\')`,
      );
    }
    const sqlWhere = where.join(' AND ');
    const from = `FROM inventaires i
      INNER JOIN biens_immos b ON b.id = i.bien_id
      ${PLACE_JOINS}
      LEFT JOIN emplacements ec ON ec.id = i.emplacement_constate_id
      LEFT JOIN zones zc ON zc.id = ec.zone_id
      LEFT JOIN sites sc ON sc.id = zc.site_id
      INNER JOIN users u ON u.id = i.utilisateur_id`;
    const limit = Math.min(query.limit ?? 20, 100);
    const page = query.page ?? 1;
    const [count] = await this.dataSource.query<{ total: number }[]>(
      `SELECT count(*)::int AS total ${from} WHERE ${sqlWhere}`,
      params,
    );
    const rows = await this.dataSource.query<Record<string, unknown>[]>(
      `SELECT i.id, i.bien_id AS "bienId", b.code_bien AS "codeBien",
              b.designation, i.etat_constate AS "etatConstate",
              i.emplacement_constate_id AS "emplacementConstateId",
              i.commentaire, i.photo_document_id AS "photoDocumentId",
              i.url_photo AS "urlPhoto",
              i.constate_le AS "constateLe", i.utilisateur_id AS "utilisateurId",
              u.nom AS "utilisateurNom", u.prenom AS "utilisateurPrenom",
              sc.id AS "siteId", sc.code AS "siteCode", sc.nom AS "siteNom",
              zc.id AS "zoneId", zc.code AS "zoneCode", zc.nom AS "zoneNom",
              ec.code AS "emplacementCode", ec.nom AS "emplacementNom"
       ${from}
       WHERE ${sqlWhere}
       ORDER BY i.constate_le DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit],
    );
    const total = count?.total ?? 0;
    return {
      data: rows,
      meta: {
        total,
        page,
        limit,
        totalPages: total ? Math.ceil(total / limit) : 0,
      },
    };
  }

  async findByAsset(bienId: string, actor: AuthenticatedUser) {
    try {
      await this.visibleAsset(this.dataSource.manager, bienId, actor, false);
    } catch (error) {
      if (errorCode(error) === 'BIEN_INTROUVABLE') {
        throw notFound('Bien introuvable.');
      }
      throw error;
    }
    return this.findAll({ bienId, page: 1, limit: 100 }, actor);
  }

  /** One constat per asset. The asset row is already locked by the caller. */
  private async assertFirstInventory(
    manager: EntityManager,
    bienId: string,
  ): Promise<void> {
    const [existing] = await manager.query<
      { constateLe: Date; prenom: string | null; nom: string | null }[]
    >(
      `SELECT i.constate_le AS "constateLe", u.prenom, u.nom
       FROM inventaires i
       LEFT JOIN users u ON u.id = i.utilisateur_id
       WHERE i.bien_id = $1
       ORDER BY i.constate_le DESC
       LIMIT 1`,
      [bienId],
    );
    if (!existing) {
      return;
    }
    const auteur = [existing.prenom, existing.nom]
      .filter((part) => part && part.trim().length > 0)
      .join(' ')
      .trim();
    throw conflict(
      'BIEN_DEJA_INVENTORIE',
      'Ce bien a déjà été inventorié.',
      {
        constateLe: existing.constateLe,
        ...(auteur ? { auteur } : {}),
      },
    );
  }

  private assertTarget(dto: CreateInventoryDto): void {
    if (!dto.bienId && !dto.codeBarre) {
      throw unprocessable(
        'Indiquez le code-barres scanné ou l’identifiant du bien.',
        { code: 'CIBLE_MANQUANTE' },
      );
    }
    if (dto.bienId && dto.codeBarre) {
      throw unprocessable(
        'Indiquez soit le code-barres, soit l’identifiant du bien.',
        { code: 'CIBLE_AMBIGUE' },
      );
    }
  }

  private async discardUploaded(objectPath: string | null): Promise<void> {
    if (!objectPath) {
      return;
    }
    try {
      await this.photos.remove(objectPath);
    } catch {
      // The original failure stays visible. The object can be removed later.
    }
  }

  private assertPhoto(buffer: Buffer): void {
    const kind = detectFileType(buffer);
    if (kind !== 'jpg' && kind !== 'png') {
      throw new UnsupportedMediaTypeException(
        'La photo doit être une image JPEG ou PNG.',
      );
    }
  }

  private async resolveOne(
    manager: EntityManager,
    dto: CreateInventoryDto,
    actor: AuthenticatedUser,
  ): Promise<AssetRow> {
    if (dto.codeBarre) {
      const scope = await this.scope.getScope(actor.userId);
      const resolved = await this.barcodes.resolveAssetIds(
        manager,
        [dto.codeBarre],
        scope,
      );
      const hit = resolved.get(dto.codeBarre);
      if (!hit?.bienId) {
        throw unprocessable('Bien introuvable.', { code: 'BIEN_INTROUVABLE' });
      }
      if (hit.codeDesactive) {
        throw conflict(
          'CODE_BARRE_DESACTIVE',
          'Ce code-barres a été désactivé.',
        );
      }
      return this.visibleAsset(manager, hit.bienId, actor);
    }
    return this.visibleAsset(manager, dto.bienId as string, actor);
  }

  private async visibleAsset(
    manager: EntityManager,
    id: string,
    actor: AuthenticatedUser,
    forUpdate = true,
  ): Promise<AssetRow> {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [id];
    let scopeSql = '';
    if (!scope.tous) {
      if (scope.siteIds.length === 0) {
        throw unprocessable('Bien introuvable.', { code: 'BIEN_INTROUVABLE' });
      }
      params.push([...scope.siteIds]);
      scopeSql = `AND s.id = ANY($${params.length}::uuid[])`;
    }
    const [row] = await manager.query<AssetRow[]>(
      `SELECT b.id, b.code_bien AS "codeBien", b.designation, b.etat, b.statut,
              b.emplacement_id AS "emplacementId", b.url_photo AS "urlPhoto",
              b.version, s.id AS "siteId"
       FROM biens_immos b
       ${PLACE_JOINS}
       WHERE b.id = $1 AND b.deleted_at IS NULL ${scopeSql}
       ${forUpdate ? 'FOR UPDATE OF b' : ''}`,
      params,
    );
    if (!row) {
      throw unprocessable('Bien introuvable.', { code: 'BIEN_INTROUVABLE' });
    }
    return row;
  }

  private async record(
    manager: EntityManager,
    asset: AssetRow,
    dto: CreateInventoryDto,
    photo: UploadedPhoto | undefined,
    actor: AuthenticatedUser,
    uploaded: { path: string | null },
  ): Promise<InventoryView> {
    if (isTerminalStatus(asset.statut)) {
      throw unprocessable('Ce bien est sorti du parc.', { code: 'BIEN_SORTI' });
    }
    await this.assertFirstInventory(manager, asset.id);
    await this.assertPlace(manager, dto.emplacementConstateId, actor);
    const photoUrl = photo
      ? await this.storePhoto(asset.id, photo, uploaded)
      : null;
    const inserted = await manager.insert(Inventory, {
      bienId: asset.id,
      utilisateurId: actor.userId,
      etatConstate: dto.etatConstate,
      emplacementConstateId: dto.emplacementConstateId,
      commentaire: dto.commentaire ?? null,
      photoDocumentId: null,
      urlPhoto: photoUrl,
      constateLe: new Date(),
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    const id = (inserted.identifiers[0] as { id: string }).id;
    const previousEtat = asset.etat;
    const previousPlace = asset.emplacementId;
    const stateChanged =
      previousEtat !== dto.etatConstate ||
      previousPlace !== dto.emplacementConstateId;
    const changed = stateChanged || photoUrl !== null;
    if (changed) {
      const [updated] = await manager.query<{ n: number }[]>(
        `WITH updated AS (
           UPDATE biens_immos
           SET etat = $2,
               emplacement_id = $3,
               url_photo = CASE WHEN $6::varchar IS NULL THEN url_photo ELSE $6 END,
               version = version + 1,
               updated_at = now(),
               updated_by = $4
           WHERE id = $1 AND version = $5
           RETURNING id
         )
         SELECT count(*)::int AS n FROM updated`,
        [
          asset.id,
          dto.etatConstate,
          dto.emplacementConstateId,
          actor.userId,
          asset.version,
          photoUrl,
        ],
      );
      if (!updated?.n) {
        throw conflict(
          'CONFLIT_VERSION',
          'La ressource a été modifiée entre-temps. Rechargez-la puis réessayez.',
        );
      }
      await this.audit.record(manager, {
        bienId: asset.id,
        action: AuditAction.INVENTAIRE,
        before: {
          etat: previousEtat,
          emplacementId: previousPlace,
          urlPhoto: asset.urlPhoto,
        },
        after: {
          etat: dto.etatConstate,
          emplacementId: dto.emplacementConstateId,
          urlPhoto: photoUrl ?? asset.urlPhoto,
        },
        referenceExterne: id,
      });
    }
    const saved = await manager.findOneByOrFail(Inventory, { id });
    return {
      id: saved.id,
      bienId: asset.id,
      codeBien: asset.codeBien,
      designation: asset.designation,
      etatConstate: saved.etatConstate,
      emplacementConstateId: saved.emplacementConstateId,
      commentaire: saved.commentaire,
      photoDocumentId: saved.photoDocumentId,
      urlPhoto: saved.urlPhoto,
      constateLe: saved.constateLe,
      utilisateurId: saved.utilisateurId,
      ficheModifiee: changed,
    };
  }

  private async ownedInventory(
    manager: EntityManager,
    id: string,
  ): Promise<{
    bienId: string;
    utilisateurId: string;
    urlPhoto: string | null;
    constateLe: Date;
  }> {
    const [row] = await manager.query<
      {
        bienId: string;
        utilisateurId: string;
        urlPhoto: string | null;
        constateLe: Date;
      }[]
    >(
      `SELECT bien_id AS "bienId", utilisateur_id AS "utilisateurId",
              url_photo AS "urlPhoto", constate_le AS "constateLe"
       FROM inventaires
       WHERE id = $1`,
      [id],
    );
    if (!row) {
      throw notFound('Constat introuvable.');
    }
    return row;
  }

  private async syncAsset(
    manager: EntityManager,
    asset: AssetRow,
    dto: UpdateInventoryDto,
    photoUrl: string | null,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const [updated] = await manager.query<{ n: number }[]>(
      `WITH updated AS (
         UPDATE biens_immos
         SET etat = $2,
             emplacement_id = $3,
             url_photo = CASE WHEN $6::varchar IS NULL THEN url_photo ELSE $6 END,
             version = version + 1,
             updated_at = now(),
             updated_by = $4
         WHERE id = $1 AND version = $5 AND deleted_at IS NULL
         RETURNING id
       )
       SELECT count(*)::int AS n FROM updated`,
      [
        asset.id,
        dto.etatConstate,
        dto.emplacementConstateId,
        actor.userId,
        asset.version,
        photoUrl,
      ],
    );
    if (!updated?.n) {
      throw conflict(
        'CONFLIT_VERSION',
        'La ressource a été modifiée entre-temps. Rechargez-la puis réessayez.',
      );
    }
  }

  private async assertPlace(
    manager: EntityManager,
    emplacementId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [emplacementId];
    let scopeSql = '';
    if (!scope.tous) {
      params.push([...scope.siteIds]);
      scopeSql = `AND s.id = ANY($${params.length}::uuid[])`;
    }
    const [place] = await manager.query<{ id: string }[]>(
      `SELECT e.id
       FROM emplacements e
       INNER JOIN zones z ON z.id = e.zone_id AND z.deleted_at IS NULL
       INNER JOIN sites s ON s.id = z.site_id AND s.deleted_at IS NULL
       WHERE e.id = $1 AND e.deleted_at IS NULL ${scopeSql}`,
      params,
    );
    if (!place) {
      throw unprocessable('Emplacement introuvable.', {
        code: 'EMPLACEMENT_INTROUVABLE',
      });
    }
  }

  private async storePhoto(
    bienId: string,
    photo: UploadedPhoto,
    uploaded: { path: string | null },
  ): Promise<string> {
    const stored = await this.photos.upload(bienId, photo.buffer);
    uploaded.path = stored.path;
    return stored.url;
  }
}

function errorCode(error: unknown): string | null {
  if (!error || typeof error !== 'object' || !('getResponse' in error)) {
    return null;
  }
  const response = (error as { getResponse: () => unknown }).getResponse();
  if (!response || typeof response !== 'object' || !('details' in response)) {
    return null;
  }
  const details = (response as { details?: { code?: string } }).details;
  return typeof details?.code === 'string' ? details.code : null;
}
