import {
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { isTerminalStatus } from '../../common/assets/asset-rules';
import { perimeterMatchSql } from '../../common/campaigns/campaign-scope';
import { guardViolationToException } from '../../common/errors/guard-violation';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../common/referentials/http';
import { nextSequenceValue } from '../../common/sequences/next-sequence';
import {
  formatTransferReference,
  transferSequenceKey,
} from '../../common/transfers/transfer-reference';
import {
  ACTIVE_TRANSFER_STATUSES,
  applyTransfer,
  AssetHolding,
  canAttachDocument,
  canDetachDocument,
  commonValue,
  destinationError,
  executionParameters,
  holdingDrift,
  isDeletableStatus,
  targetStatus,
  TransferAction,
  TransferDestination,
  transferHasEffect,
  transitionError,
} from '../../common/transfers/transfer-rules';
import { transferScopeSql } from '../../common/transfers/transfer-scope';
import { SiteScope } from '../auth/authorization/site-scope.service';
import { SiteScopeService } from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/enums/audit-action.enum';
import { AssetCondition, AssetStatus } from '../assets/enums/asset.enums';
import {
  DOCUMENT_LINKS,
  DocumentsService,
} from '../documents/documents.service';
import { DocumentType } from '../documents/enums/document-type.enum';
import { PlaceType } from '../places/enums/place-type.enum';
import { SettingsService } from '../settings/settings.service';
import { SETTING_KEYS } from '../settings/setting-keys';
import {
  CancelTransferDto,
  CreateTransferDto,
  RejectTransferDto,
  TransferActionDto,
  TransferLineInputDto,
  UpdateTransferDto,
  ValidateTransferDto,
} from './dto/transfer.dto';
import { Transfer } from './entities/transfer.entity';
import { TransferLine } from './entities/transfer-line.entity';
import { TransferStatus, TransferType } from './enums/transfer.enums';
import { TransfersQueryService } from './transfers-query.service';

/** An asset as seen by a transfer: its holding, plus the site its place belongs to. */
interface AssetRow extends AssetHolding {
  id: string;
  codeBien: string;
  statut: AssetStatus;
  etat: AssetCondition;
  siteId: string | null;
}

interface CampaignHit {
  campagneId: string;
  campagneCode: string;
  bienId: string;
}

@Injectable()
export class TransfersService {
  private readonly logger = new Logger(TransfersService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly documents: DocumentsService,
    private readonly reader: TransfersQueryService,
  ) {}

  // ---------------------------------------------------------------- draft

  async create(dto: CreateTransferDto, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    const id = await this.dataSource.transaction(async (manager) => {
      const destination = destinationOf(dto);
      this.assertDestinationRule(dto.type, destination);
      await this.assertDestinationTargets(
        manager,
        dto.type,
        destination,
        scope,
      );
      const ids = this.distinctAssetIds(dto.lignes);
      const assets = this.requireAssets(
        await this.loadAssets(manager, ids, false),
        ids,
        scope,
      );
      this.assertAssetsUsable(assets);
      await this.assertNotInActiveTransfer(manager, ids, null);
      this.assertHasEffect(dto.type, destination, assets);

      const year = new Date().getUTCFullYear();
      const sequence = await nextSequenceValue(
        manager,
        transferSequenceKey(year),
      );
      const inserted = await manager.insert(Transfer, {
        reference: formatTransferReference(year, sequence),
        type: dto.type,
        statut: TransferStatus.BROUILLON,
        serviceSourceId: commonValue(assets.map((asset) => asset.serviceId)),
        serviceDestinationId: destination.serviceId,
        emplacementDestinationId: destination.emplacementId,
        responsableDestinationId: destination.responsableId,
        motif: dto.motif,
        demandeurId: actor.userId,
        createdBy: actor.userId,
        updatedBy: actor.userId,
      });
      const transferId = (inserted.identifiers[0] as { id: string }).id;
      await this.insertLines(manager, transferId, dto.lignes, assets, actor);
      return transferId;
    });
    return this.reader.findOne(id, actor);
  }

  async update(id: string, dto: UpdateTransferDto, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    await this.dataSource.transaction(async (manager) => {
      const transfer = await this.lockVisible(manager, id, actor);
      this.assertVersion(transfer.version, dto.version);
      if (transfer.statut !== TransferStatus.BROUILLON) {
        throw this.invalidTransition(
          `Seul un brouillon peut être modifié. Statut actuel : ${transfer.statut}.`,
          transfer.statut,
        );
      }
      const type = dto.type ?? transfer.type;
      const destination: TransferDestination = {
        emplacementId:
          dto.emplacementDestinationId !== undefined
            ? dto.emplacementDestinationId
            : transfer.emplacementDestinationId,
        serviceId:
          dto.serviceDestinationId !== undefined
            ? dto.serviceDestinationId
            : transfer.serviceDestinationId,
        responsableId:
          dto.responsableDestinationId !== undefined
            ? dto.responsableDestinationId
            : transfer.responsableDestinationId,
      };
      this.assertDestinationRule(type, destination);
      await this.assertDestinationTargets(manager, type, destination, scope);

      const lines = dto.lignes
        ? dto.lignes
        : (
            await manager.find(TransferLine, {
              where: { transfertId: id },
              order: { createdAt: 'ASC' },
            })
          ).map((line) => ({
            bienId: line.bienId,
            observation: line.observation,
          }));
      const ids = this.distinctAssetIds(lines);
      const assets = this.requireAssets(
        await this.loadAssets(manager, ids, false),
        ids,
        scope,
      );
      this.assertAssetsUsable(assets);
      await this.assertNotInActiveTransfer(manager, ids, id);
      this.assertHasEffect(type, destination, assets);

      if (dto.lignes) {
        await manager.query(
          `DELETE FROM transferts_biens_lignes WHERE transfert_id = $1`,
          [id],
        );
        await this.insertLines(manager, id, dto.lignes, assets, actor);
      }
      await this.saveHeader(manager, transfer, actor, {
        type,
        motif: dto.motif ?? transfer.motif,
        serviceSourceId: commonValue(assets.map((asset) => asset.serviceId)),
        serviceDestinationId: destination.serviceId,
        emplacementDestinationId: destination.emplacementId,
        responsableDestinationId: destination.responsableId,
      });
    });
    return this.reader.findOne(id, actor);
  }

  // ------------------------------------------------------------- circuit

  async submit(id: string, dto: TransferActionDto, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    await this.dataSource.transaction(async (manager) => {
      const transfer = await this.loadForAction(
        manager,
        id,
        dto.version,
        actor,
        'soumettre',
      );
      const lines = await manager.find(TransferLine, {
        where: { transfertId: id },
      });
      if (lines.length === 0) {
        throw unprocessable('Un transfert sans bien ne peut pas être soumis.', {
          code: 'TRANSFERT_SANS_LIGNE',
        });
      }
      const destination = destinationOf(transfer);
      this.assertDestinationRule(transfer.type, destination);
      await this.assertDestinationTargets(
        manager,
        transfer.type,
        destination,
        scope,
      );
      const ids = lines.map((line) => line.bienId);
      // Row locks (sorted by id) make the « one active transfer per asset » check race-free.
      const assets = this.requireAssets(
        await this.loadAssets(manager, ids, true),
        ids,
        scope,
      );
      this.assertAssetsUsable(assets);
      await this.assertNotInActiveTransfer(manager, ids, id);
      this.assertHasEffect(transfer.type, destination, assets);
      await this.refreshSnapshot(manager, id, assets, actor);
      await this.saveHeader(manager, transfer, actor, {
        statut: targetStatus('soumettre'),
        serviceSourceId: commonValue(assets.map((asset) => asset.serviceId)),
      });
    });
    return this.reader.findOne(id, actor);
  }

  async validate(
    id: string,
    dto: ValidateTransferDto,
    actor: AuthenticatedUser,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const transfer = await this.loadForAction(
        manager,
        id,
        dto.version,
        actor,
        'valider',
      );
      this.assertSeparationOfDuties(transfer, actor, 'valider');
      await this.saveHeader(manager, transfer, actor, {
        statut: targetStatus('valider'),
        valideurId: actor.userId,
        dateValidation: new Date(),
        commentaireValidation: dto.commentaire ?? null,
      });
    });
    return this.reader.findOne(id, actor);
  }

  async reject(id: string, dto: RejectTransferDto, actor: AuthenticatedUser) {
    await this.dataSource.transaction(async (manager) => {
      const transfer = await this.loadForAction(
        manager,
        id,
        dto.version,
        actor,
        'rejeter',
      );
      this.assertSeparationOfDuties(transfer, actor, 'rejeter');
      await this.saveHeader(manager, transfer, actor, {
        statut: targetStatus('rejeter'),
        valideurId: actor.userId,
        dateValidation: new Date(),
        commentaireValidation: dto.motif,
      });
    });
    return this.reader.findOne(id, actor);
  }

  async cancel(id: string, dto: CancelTransferDto, actor: AuthenticatedUser) {
    await this.dataSource.transaction(async (manager) => {
      const transfer = await this.loadForAction(
        manager,
        id,
        dto.version,
        actor,
        'annuler',
      );
      const reason = dto.motif ? `Annulation : ${dto.motif}` : null;
      const comment = [transfer.commentaireValidation, reason]
        .filter((part): part is string => Boolean(part))
        .join('\n');
      await this.saveHeader(manager, transfer, actor, {
        statut: targetStatus('annuler'),
        commentaireValidation: comment.length > 0 ? comment : null,
      });
    });
    return this.reader.findOne(id, actor);
  }

  async execute(id: string, dto: TransferActionDto, actor: AuthenticatedUser) {
    const hits = await this.dataSource.transaction(async (manager) => {
      const transfer = await this.loadForAction(
        manager,
        id,
        dto.version,
        actor,
        'executer',
      );
      const lines = await manager.find(TransferLine, {
        where: { transfertId: id },
      });
      const ids = lines.map((line) => line.bienId);
      const found = await this.loadAssets(manager, ids, true);
      const destination = destinationOf(transfer);

      for (const line of lines) {
        const asset = found.get(line.bienId);
        if (!asset) {
          throw conflict(
            'BIEN_INDISPONIBLE',
            'Un bien de ce transfert n’existe plus : annulez le transfert.',
          );
        }
        if (isTerminalStatus(asset.statut)) {
          throw this.assetSorti(asset.codeBien);
        }
        const drift = holdingDrift(
          {
            emplacementId: line.emplacementSourceId,
            serviceId: line.serviceSourceId,
            responsableId: line.responsableSourceId,
          },
          asset,
        );
        if (drift.length > 0) {
          throw conflict(
            'BIEN_MODIFIE_DEPUIS_LA_DEMANDE',
            `Le bien ${asset.codeBien} a été modifié depuis la demande : annulez ce transfert puis recréez-le.`,
            { codeBien: asset.codeBien, champs: drift },
          );
        }
      }
      // The executor need not see the destination site: only its existence is checked.
      await this.assertDestinationTargets(manager, transfer.type, destination, {
        tous: true,
      });

      const params = executionParameters(transfer.type, destination);
      await manager.query(
        `UPDATE biens_immos
         SET emplacement_id = COALESCE($2::uuid, emplacement_id),
             service_id = COALESCE($3::uuid, service_id),
             responsable_id = CASE WHEN $4::boolean THEN NULL
                                   ELSE COALESCE($5::uuid, responsable_id) END,
             version = version + 1,
             updated_at = now(),
             updated_by = $6
         WHERE id = ANY($1::uuid[])`,
        [
          ids,
          params.emplacementId,
          params.serviceId,
          params.clearResponsable,
          params.responsableId,
          actor.userId,
        ],
      );
      for (const line of lines) {
        const asset = found.get(line.bienId) as AssetRow;
        const before = holdingOf(asset);
        await this.audit.record(manager, {
          bienId: asset.id,
          action: AuditAction.TRANSFERT,
          before: { ...before },
          after: { ...applyTransfer(transfer.type, destination, before) },
          referenceExterne: transfer.id,
        });
      }
      const hits = await this.campaignsConcerned(manager, lines, destination);
      await this.saveHeader(manager, transfer, actor, {
        statut: targetStatus('executer'),
        dateExecution: new Date(),
      });
      return hits.map((hit) => ({ ...hit, reference: transfer.reference }));
    });
    // Logged after the commit: a rolled-back execution must not leave a warning.
    for (const hit of hits) {
      this.logger.warn({
        msg: 'Bien déplacé par un transfert alors qu’une campagne d’inventaire est en cours sur son périmètre',
        transfert: hit.reference,
        campagne: hit.campagneCode,
        campagneId: hit.campagneId,
        bienId: hit.bienId,
        userId: actor.userId,
      });
    }
    return this.reader.findOne(id, actor);
  }

  // ------------------------------------------------- deletion / restoration

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const transfer = await this.lockVisible(manager, id, actor);
      if (!isDeletableStatus(transfer.statut)) {
        throw this.invalidTransition(
          `Seul un transfert au statut BROUILLON, REJETE ou ANNULE peut être supprimé. Statut actuel : ${transfer.statut}.`,
          transfer.statut,
        );
      }
      await manager.update(
        Transfer,
        { id },
        { deletedAt: new Date(), updatedBy: actor.userId },
      );
    });
  }

  async restore(id: string, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    await this.dataSource.transaction(async (manager) => {
      const params: unknown[] = [id];
      const [row] = await manager.query<{ deletedAt: Date | null }[]>(
        `SELECT t.deleted_at AS "deletedAt" FROM transferts_biens t
         WHERE t.id = $1 ${transferScopeSql(scope, params)}
         FOR UPDATE OF t`,
        params,
      );
      if (!row) {
        throw notFound('Transfert introuvable.');
      }
      if (!row.deletedAt) {
        throw conflict('DEJA_ACTIF', 'Ce transfert n’est pas supprimé.');
      }
      const [unavailable] = await manager.query<{ codeBien: string }[]>(
        `SELECT b.code_bien AS "codeBien"
         FROM transferts_biens_lignes l
         INNER JOIN biens_immos b ON b.id = l.bien_id
         WHERE l.transfert_id = $1
           AND (b.deleted_at IS NOT NULL OR b.statut = ANY($2::varchar[]))
         LIMIT 1`,
        [
          id,
          [
            AssetStatus.CEDE,
            AssetStatus.MIS_AU_REBUT,
            AssetStatus.PERDU,
            AssetStatus.VOLE,
          ],
        ],
      );
      if (unavailable) {
        throw conflict(
          'BIEN_INDISPONIBLE',
          `Le bien ${unavailable.codeBien} a été supprimé ou est sorti : ce transfert ne peut pas être restauré.`,
          { codeBien: unavailable.codeBien },
        );
      }
      await manager.query(
        `UPDATE transferts_biens SET deleted_at = NULL, updated_at = now(), updated_by = $2
         WHERE id = $1`,
        [id, actor.userId],
      );
    });
    return this.reader.findOne(id, actor);
  }

  // ------------------------------------------------------------ documents

  async listDocuments(id: string, actor: AuthenticatedUser) {
    await this.requireVisible(id, actor);
    return this.reader.listDocuments(id);
  }

  async attachDocument(
    id: string,
    file: { originalname: string; buffer: Buffer } | undefined,
    typeDocument: string,
    description: string | null,
    actor: AuthenticatedUser,
  ) {
    if (!file) {
      throw unprocessable('Le fichier est obligatoire.');
    }
    if (!Object.values(DocumentType).includes(typeDocument as DocumentType)) {
      throw unprocessable('Le type de document est invalide.');
    }
    const maxMo = await this.settings.getPositiveNumber(
      SETTING_KEYS.TAILLE_MAX_UPLOAD_MO,
      20,
    );
    const document = await this.dataSource.transaction(async (manager) => {
      const transfer = await this.lockVisible(manager, id, actor);
      if (!canAttachDocument(transfer.statut)) {
        throw this.invalidTransition(
          'Impossible de joindre un document à un transfert annulé.',
          transfer.statut,
        );
      }
      return this.documents.attach(manager, {
        link: DOCUMENT_LINKS.transfert,
        ownerId: id,
        ownerLabel: 'ce transfert',
        file: { originalName: file.originalname, buffer: file.buffer },
        typeDocument: typeDocument as DocumentType,
        description,
        userId: actor.userId,
        maxBytes: maxMo * 1024 * 1024,
      });
    });
    this.logger.log({
      msg: 'Document joint à un transfert',
      userId: actor.userId,
      transfertId: id,
      documentId: document.id,
    });
    return {
      id: document.id,
      nomOriginal: document.nomOriginal,
      typeDocument: document.typeDocument,
      tailleOctets: document.tailleOctets,
    };
  }

  async detachDocument(
    id: string,
    documentId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const transfer = await this.lockVisible(manager, id, actor);
      if (!canDetachDocument(transfer.statut)) {
        throw this.invalidTransition(
          `Les pièces d’un transfert au statut ${transfer.statut} ne peuvent plus être retirées.`,
          transfer.statut,
        );
      }
      const removed = await this.documents.detach(manager, {
        link: DOCUMENT_LINKS.transfert,
        ownerId: id,
        documentId,
      });
      if (!removed) {
        throw notFound('Document introuvable.');
      }
    });
    this.logger.log({
      msg: 'Document retiré d’un transfert',
      userId: actor.userId,
      transfertId: id,
      documentId,
    });
  }

  // -------------------------------------------------------------- helpers

  /** Visibility check outside any transaction (reads only). */
  private async requireVisible(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [id];
    const [row] = await this.dataSource.query<{ id: string }[]>(
      `SELECT t.id FROM transferts_biens t
       WHERE t.id = $1 AND t.deleted_at IS NULL ${transferScopeSql(scope, params)}`,
      params,
    );
    if (!row) {
      throw notFound('Transfert introuvable.');
    }
  }

  /** Visible, non-deleted transfer, row-locked for the rest of the transaction. */
  private async lockVisible(
    manager: EntityManager,
    id: string,
    actor: AuthenticatedUser,
  ): Promise<Transfer> {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [id];
    const [row] = await manager.query<{ id: string }[]>(
      `SELECT t.id FROM transferts_biens t
       WHERE t.id = $1 AND t.deleted_at IS NULL ${transferScopeSql(scope, params)}
       FOR UPDATE OF t`,
      params,
    );
    if (!row) {
      throw notFound('Transfert introuvable.');
    }
    return manager.findOneByOrFail(Transfer, { id });
  }

  /** Locks the transfer, checks the client's version, then the transition. */
  private async loadForAction(
    manager: EntityManager,
    id: string,
    version: number,
    actor: AuthenticatedUser,
    action: TransferAction,
  ): Promise<Transfer> {
    const transfer = await this.lockVisible(manager, id, actor);
    this.assertVersion(transfer.version, version);
    const error = transitionError(transfer.statut, action);
    if (error) {
      throw this.invalidTransition(error, transfer.statut);
    }
    return transfer;
  }

  private assertVersion(current: number, received: number): void {
    if (current !== received) {
      throw conflict(
        'CONFLIT_VERSION',
        'La ressource a été modifiée entre-temps. Rechargez-la puis réessayez.',
      );
    }
  }

  private invalidTransition(message: string, statut: TransferStatus) {
    return conflict('TRANSITION_INVALIDE', message, { statutActuel: statut });
  }

  /** The requester cannot validate nor reject their own request. */
  private assertSeparationOfDuties(
    transfer: Transfer,
    actor: AuthenticatedUser,
    verb: 'valider' | 'rejeter',
  ): void {
    if (transfer.demandeurId === actor.userId) {
      throw guardViolationToException({
        status: HttpStatus.FORBIDDEN,
        code: 'AUTO_VALIDATION_INTERDITE',
        message: `Le demandeur d’un transfert ne peut pas le ${verb} lui-même.`,
      });
    }
  }

  private async saveHeader(
    manager: EntityManager,
    transfer: Transfer,
    actor: AuthenticatedUser,
    patch: Partial<Transfer>,
  ): Promise<void> {
    const result = await manager.update(
      Transfer,
      { id: transfer.id, version: transfer.version },
      { ...patch, version: transfer.version + 1, updatedBy: actor.userId },
    );
    if (!result.affected) {
      throw conflict(
        'CONFLIT_VERSION',
        'La ressource a été modifiée entre-temps. Rechargez-la puis réessayez.',
      );
    }
  }

  private assertDestinationRule(
    type: TransferType,
    destination: TransferDestination,
  ): void {
    const message = destinationError(type, destination);
    if (message) {
      throw unprocessable(message);
    }
  }

  private async assertDestinationTargets(
    manager: EntityManager,
    type: TransferType,
    destination: TransferDestination,
    scope: SiteScope,
  ): Promise<void> {
    if (destination.emplacementId) {
      const [place] = await manager.query<
        { siteId: string; type: PlaceType }[]
      >(
        `SELECT s.id AS "siteId", e.type
         FROM emplacements e
         INNER JOIN zones z ON z.id = e.zone_id AND z.deleted_at IS NULL
         INNER JOIN localisations l ON l.id = z.localisation_id AND l.deleted_at IS NULL
         INNER JOIN sites s ON s.id = l.site_id AND s.deleted_at IS NULL
         WHERE e.id = $1 AND e.deleted_at IS NULL`,
        [destination.emplacementId],
      );
      if (!place || (!scope.tous && !scope.siteIds.includes(place.siteId))) {
        throw notFound('Emplacement de destination introuvable.');
      }
      if (type === TransferType.RETOUR && place.type !== PlaceType.ENTREPOT) {
        throw unprocessable(
          'Un retour doit viser un emplacement de type ENTREPOT.',
          { code: 'RETOUR_HORS_ENTREPOT' },
        );
      }
    }
    if (destination.serviceId) {
      const [service] = await manager.query<{ id: string }[]>(
        `SELECT id FROM services WHERE id = $1 AND deleted_at IS NULL`,
        [destination.serviceId],
      );
      if (!service) {
        throw unprocessable('Le service de destination est introuvable.');
      }
    }
    if (destination.responsableId) {
      const [user] = await manager.query<{ id: string }[]>(
        `SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL AND actif = true`,
        [destination.responsableId],
      );
      if (!user) {
        throw unprocessable(
          'Le responsable de destination doit être un utilisateur actif.',
        );
      }
    }
  }

  private distinctAssetIds(lines: readonly TransferLineInputDto[]): string[] {
    const ids = lines.map((line) => line.bienId);
    if (new Set(ids).size !== ids.length) {
      throw unprocessable(
        'Un bien ne peut figurer qu’une seule fois dans un transfert.',
      );
    }
    return ids;
  }

  /** Assets by id; with `lock`, rows are locked in id order (no deadlock between transfers). */
  private async loadAssets(
    manager: EntityManager,
    ids: readonly string[],
    lock: boolean,
  ): Promise<Map<string, AssetRow>> {
    const rows = await manager.query<AssetRow[]>(
      `SELECT b.id, b.code_bien AS "codeBien", b.statut, b.etat,
              b.emplacement_id AS "emplacementId", b.service_id AS "serviceId",
              b.responsable_id AS "responsableId", l.site_id AS "siteId"
       FROM biens_immos b
       LEFT JOIN emplacements e ON e.id = b.emplacement_id
       LEFT JOIN zones z ON z.id = e.zone_id
       LEFT JOIN localisations l ON l.id = z.localisation_id
       WHERE b.id = ANY($1::uuid[]) AND b.deleted_at IS NULL
       ORDER BY b.id
       ${lock ? 'FOR UPDATE OF b' : ''}`,
      [ids],
    );
    return new Map(rows.map((row) => [row.id, row]));
  }

  /** Keeps the request order; a missing or out-of-scope asset answers 404. */
  private requireAssets(
    found: Map<string, AssetRow>,
    ids: readonly string[],
    scope: SiteScope,
  ): AssetRow[] {
    return ids.map((id) => {
      const asset = found.get(id);
      if (
        !asset ||
        (!scope.tous &&
          (!asset.siteId || !scope.siteIds.includes(asset.siteId)))
      ) {
        throw new NotFoundException({
          message: 'Bien introuvable.',
          details: { bienId: id },
        });
      }
      return asset;
    });
  }

  private assertAssetsUsable(assets: readonly AssetRow[]): void {
    for (const asset of assets) {
      if (isTerminalStatus(asset.statut)) {
        throw this.assetSorti(asset.codeBien);
      }
    }
  }

  private assetSorti(codeBien: string) {
    return conflict(
      'BIEN_SORTI',
      `Le bien ${codeBien} est sorti : il ne peut plus faire l’objet d’un transfert.`,
      { codeBien },
    );
  }

  private async assertNotInActiveTransfer(
    manager: EntityManager,
    ids: readonly string[],
    ignoredTransferId: string | null,
  ): Promise<void> {
    const [row] = await manager.query<
      { codeBien: string; reference: string }[]
    >(
      `SELECT b.code_bien AS "codeBien", t.reference
       FROM transferts_biens_lignes l
       INNER JOIN transferts_biens t ON t.id = l.transfert_id
         AND t.deleted_at IS NULL AND t.statut = ANY($2::varchar[])
       INNER JOIN biens_immos b ON b.id = l.bien_id
       WHERE l.bien_id = ANY($1::uuid[]) AND ($3::uuid IS NULL OR t.id <> $3::uuid)
       ORDER BY b.code_bien
       LIMIT 1`,
      [ids, [...ACTIVE_TRANSFER_STATUSES], ignoredTransferId],
    );
    if (row) {
      throw conflict(
        'BIEN_DANS_TRANSFERT_ACTIF',
        `Le bien ${row.codeBien} figure déjà dans le transfert ${row.reference}, en cours.`,
        { codeBien: row.codeBien, transfertReference: row.reference },
      );
    }
  }

  private assertHasEffect(
    type: TransferType,
    destination: TransferDestination,
    assets: readonly AssetRow[],
  ): void {
    if (!transferHasEffect(type, destination, assets.map(holdingOf))) {
      throw unprocessable(
        'Ce transfert ne changerait rien : tous les biens sont déjà à la destination demandée.',
        { code: 'TRANSFERT_SANS_EFFET' },
      );
    }
  }

  private async insertLines(
    manager: EntityManager,
    transferId: string,
    inputs: readonly TransferLineInputDto[],
    assets: readonly AssetRow[],
    actor: AuthenticatedUser,
  ): Promise<void> {
    await manager.insert(
      TransferLine,
      assets.map((asset, index) => ({
        transfertId: transferId,
        bienId: asset.id,
        emplacementSourceId: asset.emplacementId,
        serviceSourceId: asset.serviceId,
        responsableSourceId: asset.responsableId,
        etatAuDepart: asset.etat,
        observation: inputs[index]?.observation ?? null,
        createdBy: actor.userId,
        updatedBy: actor.userId,
      })),
    );
  }

  /** Re-reads the source of every line (the assets may have moved since the draft). */
  private async refreshSnapshot(
    manager: EntityManager,
    transferId: string,
    assets: readonly AssetRow[],
    actor: AuthenticatedUser,
  ): Promise<void> {
    await manager.query(
      `UPDATE transferts_biens_lignes tl
       SET emplacement_source_id = v.emplacement_id,
           service_source_id = v.service_id,
           responsable_source_id = v.responsable_id,
           etat_au_depart = v.etat,
           updated_at = now(),
           updated_by = $6
       FROM unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::uuid[], $5::varchar[])
         AS v(bien_id, emplacement_id, service_id, responsable_id, etat)
       WHERE tl.transfert_id = $7 AND tl.bien_id = v.bien_id`,
      [
        assets.map((asset) => asset.id),
        assets.map((asset) => asset.emplacementId),
        assets.map((asset) => asset.serviceId),
        assets.map((asset) => asset.responsableId),
        assets.map((asset) => asset.etat),
        actor.userId,
        transferId,
      ],
    );
  }

  /**
   * Running inventory campaigns whose perimeter contains the place an asset leaves
   * or reaches (section 7.3: a warning, never a block).
   */
  private async campaignsConcerned(
    manager: EntityManager,
    lines: readonly TransferLine[],
    destination: TransferDestination,
  ): Promise<CampaignHit[]> {
    const assetIds: string[] = [];
    const placeIds: string[] = [];
    for (const line of lines) {
      for (const placeId of [
        line.emplacementSourceId,
        destination.emplacementId,
      ]) {
        if (placeId) {
          assetIds.push(line.bienId);
          placeIds.push(placeId);
        }
      }
    }
    if (assetIds.length === 0) {
      return [];
    }
    return manager.query<CampaignHit[]>(
      `SELECT DISTINCT c.id AS "campagneId", c.code AS "campagneCode", m.bien_id AS "bienId"
       FROM unnest($1::uuid[], $2::uuid[]) AS m(bien_id, emplacement_id)
       INNER JOIN emplacements e ON e.id = m.emplacement_id
       INNER JOIN zones z ON z.id = e.zone_id
       INNER JOIN localisations l ON l.id = z.localisation_id
       INNER JOIN campagnes_perimetres p ON ${perimeterMatchSql('p', 'l', 'z')}
       INNER JOIN campagnes_inventaire c ON c.id = p.campagne_id
         AND c.statut = 'EN_COURS' AND c.deleted_at IS NULL`,
      [assetIds, placeIds],
    );
  }
}

function destinationOf(source: {
  emplacementDestinationId?: string | null;
  serviceDestinationId?: string | null;
  responsableDestinationId?: string | null;
}): TransferDestination {
  return {
    emplacementId: source.emplacementDestinationId ?? null,
    serviceId: source.serviceDestinationId ?? null,
    responsableId: source.responsableDestinationId ?? null,
  };
}

function holdingOf(asset: AssetHolding): AssetHolding {
  return {
    emplacementId: asset.emplacementId,
    serviceId: asset.serviceId,
    responsableId: asset.responsableId,
  };
}
