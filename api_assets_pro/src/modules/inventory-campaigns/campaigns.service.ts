import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  agentShapeError,
  campaignDateError,
  CampaignAction,
  canAttachDocument,
  canDetachDocument,
  canReplaceAgents,
  canReplaceScopes,
  headerEditError,
  INVENTORIED_ASSET_STATUSES,
  isDeletableStatus,
  ScopeFacts,
  scopeHierarchyError,
  scopeShapeError,
  targetStatus,
  transitionError,
} from '../../common/campaigns/campaign-rules';
import {
  campaignSequenceKey,
  formatCampaignCode,
} from '../../common/campaigns/campaign-code';
import { perimeterMatchSql } from '../../common/campaigns/campaign-scope';
import { guardViolationToException } from '../../common/errors/guard-violation';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../common/referentials/http';
import { nextSequenceValue } from '../../common/sequences/next-sequence';
import {
  SiteScope,
  SiteScopeService,
} from '../auth/authorization/site-scope.service';
import { AuthorizationService } from '../auth/authorization/authorization.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  DOCUMENT_LINKS,
  DocumentsService,
} from '../documents/documents.service';
import { DocumentType } from '../documents/enums/document-type.enum';
import { SETTING_KEYS } from '../settings/setting-keys';
import { SettingsService } from '../settings/settings.service';
import { CampaignAccessService } from './campaign-access.service';
import { CampaignsQueryService } from './campaigns-query.service';
import {
  CampaignActionDto,
  CampaignAgentInputDto,
  CampaignScopeInputDto,
  CancelCampaignDto,
  CloseCampaignDto,
  CreateCampaignDto,
  ReplaceAgentsDto,
  ReplaceScopesDto,
  UpdateCampaignDto,
} from './dto/campaign.dto';
import { CampaignAgent } from './entities/campaign-agent.entity';
import { CampaignScope } from './entities/campaign-scope.entity';
import { InventoryCampaign } from './entities/inventory-campaign.entity';
import { CampaignStatus } from './enums/inventory.enums';

const SCAN_PERMISSION = 'campagnes-inventaire:scanner';

@Injectable()
export class CampaignsService {
  private readonly logger = new Logger(CampaignsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
    private readonly settings: SettingsService,
    private readonly documents: DocumentsService,
    private readonly authorization: AuthorizationService,
    private readonly access: CampaignAccessService,
    private readonly reader: CampaignsQueryService,
  ) {}

  // -------------------------------------------------------------- header

  async create(dto: CreateCampaignDto, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    this.assertDates(dto.dateDebut, dto.dateFin);
    const agents = dto.agents ?? [];
    const agentError = agentShapeError(agents);
    if (agentError) {
      throw unprocessable(agentError);
    }
    const id = await this.dataSource.transaction(async (manager) => {
      await this.assertActiveUser(manager, dto.responsableId, 'responsable');
      if (dto.perimetres) {
        await this.assertScopes(manager, dto.perimetres, scope);
      }
      const year = new Date().getUTCFullYear();
      const sequence = await nextSequenceValue(
        manager,
        campaignSequenceKey(year),
      );
      const inserted = await manager.insert(InventoryCampaign, {
        code: formatCampaignCode(year, sequence),
        libelle: dto.libelle,
        description: dto.description ?? null,
        dateDebut: dto.dateDebut,
        dateFin: dto.dateFin,
        statut: CampaignStatus.PLANIFIEE,
        responsableId: dto.responsableId,
        createdBy: actor.userId,
        updatedBy: actor.userId,
      });
      const campaignId = (inserted.identifiers[0] as { id: string }).id;
      if (dto.perimetres) {
        await this.insertScopes(manager, campaignId, dto.perimetres, actor);
      }
      if (agents.length > 0) {
        await this.assertAgents(manager, campaignId, agents);
        await this.insertAgents(manager, campaignId, agents, actor);
      }
      return campaignId;
    });
    return this.reader.findOne(id, actor);
  }

  async update(id: string, dto: UpdateCampaignDto, actor: AuthenticatedUser) {
    await this.dataSource.transaction(async (manager) => {
      const campaign = await this.lockWritable(manager, id, actor);
      this.assertVersion(campaign.version, dto.version);
      const fields = (
        [
          'libelle',
          'description',
          'dateDebut',
          'dateFin',
          'responsableId',
        ] as const
      ).filter((field) => dto[field] !== undefined);
      const refusal = headerEditError(campaign.statut, fields);
      if (refusal) {
        throw this.invalidTransition(refusal, campaign.statut);
      }
      const dateDebut = dto.dateDebut ?? campaign.dateDebut;
      const dateFin = dto.dateFin ?? campaign.dateFin;
      this.assertDates(dateDebut, dateFin);
      if (dto.responsableId) {
        await this.assertActiveUser(manager, dto.responsableId, 'responsable');
      }
      await this.saveHeader(manager, campaign, actor, {
        ...(dto.libelle !== undefined ? { libelle: dto.libelle } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        dateDebut,
        dateFin,
        ...(dto.responsableId !== undefined
          ? { responsableId: dto.responsableId }
          : {}),
      });
    });
    return this.reader.findOne(id, actor);
  }

  async replaceScopes(
    id: string,
    dto: ReplaceScopesDto,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.scope.getScope(actor.userId);
    await this.dataSource.transaction(async (manager) => {
      const campaign = await this.lockWritable(manager, id, actor);
      if (!canReplaceScopes(campaign.statut)) {
        throw this.invalidTransition(
          `Le périmètre ne peut être modifié que pour une campagne PLANIFIEE. Statut actuel : ${campaign.statut}.`,
          campaign.statut,
        );
      }
      await this.assertScopes(manager, dto.perimetres, scope);
      await manager.query(
        `DELETE FROM campagnes_perimetres WHERE campagne_id = $1`,
        [id],
      );
      await this.insertScopes(manager, id, dto.perimetres, actor);
      await this.assertAgentZonesInsideScopes(manager, id);
      await this.saveHeader(manager, campaign, actor, {});
    });
    return this.reader.findOne(id, actor);
  }

  async replaceAgents(
    id: string,
    dto: ReplaceAgentsDto,
    actor: AuthenticatedUser,
  ) {
    const error = agentShapeError(dto.agents);
    if (error) {
      throw unprocessable(error);
    }
    await this.dataSource.transaction(async (manager) => {
      const campaign = await this.lockWritable(manager, id, actor);
      if (!canReplaceAgents(campaign.statut)) {
        throw this.invalidTransition(
          `Les agents ne peuvent être modifiés que pour une campagne PLANIFIEE ou EN_COURS. Statut actuel : ${campaign.statut}.`,
          campaign.statut,
        );
      }
      await manager.query(
        `DELETE FROM campagnes_agents WHERE campagne_id = $1`,
        [id],
      );
      if (dto.agents.length > 0) {
        await this.assertAgents(manager, id, dto.agents);
        await this.insertAgents(manager, id, dto.agents, actor);
      }
      await this.saveHeader(manager, campaign, actor, {});
    });
    return this.reader.findOne(id, actor);
  }

  // ------------------------------------------------------------- circuit

  async start(id: string, dto: CampaignActionDto, actor: AuthenticatedUser) {
    const generated = await this.dataSource.transaction(async (manager) => {
      const campaign = await this.loadForAction(
        manager,
        id,
        dto.version,
        actor,
        'demarrer',
      );
      const [scopes] = await manager.query<{ n: number }[]>(
        `SELECT count(*)::int AS n FROM campagnes_perimetres WHERE campagne_id = $1`,
        [id],
      );
      if (!scopes || scopes.n === 0) {
        throw unprocessable(
          'Une campagne sans périmètre ne peut pas être démarrée.',
          { code: 'PERIMETRE_MANQUANT' },
        );
      }
      // One INSERT … SELECT: every operational asset whose place is in the perimeter.
      const [created] = await manager.query<{ n: number }[]>(
        `/* campagne-generation-lignes */
         WITH inserted AS (
           INSERT INTO campagnes_inventaire_lignes
             (campagne_id, bien_id, emplacement_theorique_id, statut_ligne, created_by, updated_by)
           SELECT DISTINCT $1::uuid, b.id, b.emplacement_id, 'A_VERIFIER'::varchar, $2::uuid, $2::uuid
           FROM biens_immos b
           INNER JOIN emplacements e ON e.id = b.emplacement_id
           INNER JOIN zones z ON z.id = e.zone_id
           INNER JOIN localisations l ON l.id = z.localisation_id
           INNER JOIN campagnes_perimetres p ON p.campagne_id = $1::uuid
             AND ${perimeterMatchSql('p', 'l', 'z')}
           WHERE b.deleted_at IS NULL AND b.statut = ANY($3::varchar[])
           RETURNING 1
         )
         SELECT count(*)::int AS n FROM inserted`,
        [id, actor.userId, [...INVENTORIED_ASSET_STATUSES]],
      );
      const count = created?.n ?? 0;
      if (count === 0) {
        throw unprocessable(
          'Le périmètre ne contient aucun bien à inventorier.',
          { code: 'PERIMETRE_VIDE' },
        );
      }
      await this.saveHeader(manager, campaign, actor, {
        statut: targetStatus('demarrer'),
      });
      return count;
    });
    this.logger.log({
      msg: 'Campagne d’inventaire démarrée',
      userId: actor.userId,
      campagneId: id,
      lignes: generated,
    });
    return {
      ...(await this.reader.findOne(id, actor)),
      lignesGenerees: generated,
    };
  }

  async close(id: string, dto: CloseCampaignDto, actor: AuthenticatedUser) {
    const forced = await this.dataSource.transaction(async (manager) => {
      const campaign = await this.loadForAction(
        manager,
        id,
        dto.version,
        actor,
        'cloturer',
      );
      if (
        dto.forcer === true &&
        !actor.permissions.has('campagnes-inventaire:forcer-cloture')
      ) {
        throw guardViolationToException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORCER_CLOTURE_INTERDIT',
          message: 'Vous n’avez pas le droit de forcer la clôture.',
        });
      }
      const [pending] = await manager.query<{ n: number }[]>(
        `SELECT count(*)::int AS n FROM campagnes_inventaire_lignes
         WHERE campagne_id = $1 AND statut_ligne = 'A_VERIFIER'`,
        [id],
      );
      const remaining = pending?.n ?? 0;
      if (remaining > 0 && dto.forcer !== true) {
        throw conflict(
          'LIGNES_A_VERIFIER',
          `Il reste ${remaining} ligne(s) à vérifier : scannez-les ou forcez la clôture.`,
          { nombre: remaining },
        );
      }
      if (remaining > 0) {
        await manager.query(
          `UPDATE campagnes_inventaire_lignes
           SET statut_ligne = 'NON_TROUVE', updated_at = now(), updated_by = $2
           WHERE campagne_id = $1 AND statut_ligne = 'A_VERIFIER'`,
          [id, actor.userId],
        );
      }
      await this.saveHeader(manager, campaign, actor, {
        statut: targetStatus('cloturer'),
        dateCloture: new Date(),
        cloturePar: actor.userId,
      });
      return remaining;
    });
    this.logger.log({
      msg: 'Campagne d’inventaire clôturée',
      userId: actor.userId,
      campagneId: id,
      lignesForcees: forced,
    });
    return this.reader.findOne(id, actor);
  }

  async cancel(id: string, dto: CancelCampaignDto, actor: AuthenticatedUser) {
    await this.dataSource.transaction(async (manager) => {
      const campaign = await this.loadForAction(
        manager,
        id,
        dto.version,
        actor,
        'annuler',
      );
      const reason = dto.motif ? `Annulation : ${dto.motif}` : null;
      const description = [campaign.description, reason]
        .filter((part): part is string => Boolean(part))
        .join('\n');
      await this.saveHeader(manager, campaign, actor, {
        statut: targetStatus('annuler'),
        description: description.length > 0 ? description : null,
      });
    });
    this.logger.log({
      msg: 'Campagne d’inventaire annulée',
      userId: actor.userId,
      campagneId: id,
    });
    return this.reader.findOne(id, actor);
  }

  // ------------------------------------------- deletion / restoration

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const campaign = await this.lockWritable(manager, id, actor);
      if (!isDeletableStatus(campaign.statut)) {
        throw this.invalidTransition(
          `Seule une campagne PLANIFIEE ou ANNULEE peut être supprimée. Statut actuel : ${campaign.statut}.`,
          campaign.statut,
        );
      }
      await manager.update(
        InventoryCampaign,
        { id },
        { deletedAt: new Date(), updatedBy: actor.userId },
      );
    });
  }

  async restore(id: string, actor: AuthenticatedUser) {
    await this.dataSource.transaction(async (manager) => {
      const campaign = await this.access.lock(manager, id, actor, 'update', {
        withDeleted: true,
      });
      await this.access.assertAllSitesInScope(
        manager,
        id,
        await this.scope.getScope(actor.userId),
      );
      if (!campaign.deletedAt) {
        throw conflict('DEJA_ACTIF', 'Cette campagne n’est pas supprimée.');
      }
      await manager.query(
        `UPDATE campagnes_inventaire
         SET deleted_at = NULL, updated_at = now(), updated_by = $2
         WHERE id = $1`,
        [id, actor.userId],
      );
    });
    return this.reader.findOne(id, actor);
  }

  // ----------------------------------------------------------- documents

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
      const campaign = await this.access.lock(manager, id, actor, 'share');
      if (!canAttachDocument(campaign.statut)) {
        throw this.invalidTransition(
          'Impossible de joindre un document à une campagne annulée.',
          campaign.statut,
        );
      }
      return this.documents.attach(manager, {
        link: DOCUMENT_LINKS.campagne,
        ownerId: id,
        ownerLabel: 'cette campagne',
        file: { originalName: file.originalname, buffer: file.buffer },
        typeDocument: typeDocument as DocumentType,
        description,
        userId: actor.userId,
        maxBytes: maxMo * 1024 * 1024,
      });
    });
    this.logger.log({
      msg: 'Document joint à une campagne',
      userId: actor.userId,
      campagneId: id,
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
      const campaign = await this.access.lock(manager, id, actor, 'share');
      if (!canDetachDocument(campaign.statut)) {
        throw this.invalidTransition(
          `Les pièces d’une campagne au statut ${campaign.statut} ne peuvent plus être retirées.`,
          campaign.statut,
        );
      }
      const [used] = await manager.query<{ id: string }[]>(
        `SELECT id FROM campagnes_inventaire_lignes
         WHERE campagne_id = $1 AND photo_document_id = $2 LIMIT 1`,
        [id, documentId],
      );
      if (used) {
        throw conflict(
          'DOCUMENT_UTILISE',
          'Ce document est la photo d’une ligne d’inventaire : il ne peut pas être retiré.',
        );
      }
      const removed = await this.documents.detach(manager, {
        link: DOCUMENT_LINKS.campagne,
        ownerId: id,
        documentId,
      });
      if (!removed) {
        throw notFound('Document introuvable.');
      }
    });
    this.logger.log({
      msg: 'Document retiré d’une campagne',
      userId: actor.userId,
      campagneId: id,
      documentId,
    });
  }

  // -------------------------------------------------------------- helpers

  /**
   * Write lock on a visible campaign. A non-administrator whose perimeter does not
   * cover every site of the campaign cannot change it: 404, as if it did not exist.
   */
  private async lockWritable(
    manager: EntityManager,
    id: string,
    actor: AuthenticatedUser,
  ): Promise<InventoryCampaign> {
    const campaign = await this.access.lock(manager, id, actor, 'update');
    await this.access.assertAllSitesInScope(
      manager,
      id,
      await this.scope.getScope(actor.userId),
    );
    return campaign;
  }

  private async loadForAction(
    manager: EntityManager,
    id: string,
    version: number,
    actor: AuthenticatedUser,
    action: CampaignAction,
  ): Promise<InventoryCampaign> {
    const campaign = await this.lockWritable(manager, id, actor);
    this.assertVersion(campaign.version, version);
    const error = transitionError(campaign.statut, action);
    if (error) {
      throw this.invalidTransition(error, campaign.statut);
    }
    return campaign;
  }

  private assertVersion(current: number, received: number): void {
    if (current !== received) {
      throw conflict(
        'CONFLIT_VERSION',
        'La ressource a été modifiée entre-temps. Rechargez-la puis réessayez.',
      );
    }
  }

  private invalidTransition(message: string, statut: CampaignStatus) {
    return conflict('TRANSITION_INVALIDE', message, { statutActuel: statut });
  }

  private assertDates(dateDebut: string, dateFin: string): void {
    const error = campaignDateError(dateDebut, dateFin);
    if (error) {
      throw unprocessable(error);
    }
  }

  private async saveHeader(
    manager: EntityManager,
    campaign: InventoryCampaign,
    actor: AuthenticatedUser,
    patch: Partial<InventoryCampaign>,
  ): Promise<void> {
    const result = await manager.update(
      InventoryCampaign,
      { id: campaign.id, version: campaign.version },
      { ...patch, version: campaign.version + 1, updatedBy: actor.userId },
    );
    if (!result.affected) {
      throw conflict(
        'CONFLIT_VERSION',
        'La ressource a été modifiée entre-temps. Rechargez-la puis réessayez.',
      );
    }
  }

  private async assertActiveUser(
    manager: EntityManager,
    userId: string,
    role: string,
  ): Promise<void> {
    const [user] = await manager.query<{ id: string }[]>(
      `SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL AND actif = true`,
      [userId],
    );
    if (!user) {
      throw unprocessable(`Le ${role} doit être un utilisateur actif.`);
    }
  }

  /** Shape, existence, hierarchy and the user's own perimeter (404 outside it). */
  private async assertScopes(
    manager: EntityManager,
    entries: readonly CampaignScopeInputDto[],
    scope: SiteScope,
  ): Promise<void> {
    const shape = scopeShapeError(entries);
    if (shape) {
      throw unprocessable(shape);
    }
    const siteIds = [...new Set(entries.map((entry) => entry.siteId))];
    const locationIds = [
      ...new Set(entries.flatMap((entry) => entry.localisationId ?? [])),
    ];
    const zoneIds = [
      ...new Set(entries.flatMap((entry) => entry.zoneId ?? [])),
    ];
    const sites = await manager.query<{ id: string }[]>(
      `SELECT id FROM sites WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
      [siteIds],
    );
    const knownSites = new Set(sites.map((site) => site.id));
    for (const siteId of siteIds) {
      if (
        !knownSites.has(siteId) ||
        (!scope.tous && !scope.siteIds.includes(siteId))
      ) {
        throw notFound('Site introuvable.');
      }
    }
    const locations = new Map(
      (
        await manager.query<{ id: string; siteId: string }[]>(
          `SELECT id, site_id AS "siteId" FROM localisations
           WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
          [locationIds],
        )
      ).map((row) => [row.id, row.siteId]),
    );
    const zones = new Map(
      (
        await manager.query<{ id: string; localisationId: string }[]>(
          `SELECT id, localisation_id AS "localisationId" FROM zones
           WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
          [zoneIds],
        )
      ).map((row) => [row.id, row.localisationId]),
    );
    for (const entry of entries) {
      if (entry.localisationId && !locations.has(entry.localisationId)) {
        throw unprocessable('La localisation du périmètre est introuvable.');
      }
      if (entry.zoneId && !zones.has(entry.zoneId)) {
        throw unprocessable('La zone du périmètre est introuvable.');
      }
      const facts: ScopeFacts = {
        localisationSiteId: entry.localisationId
          ? (locations.get(entry.localisationId) ?? null)
          : null,
        zoneLocalisationId: entry.zoneId
          ? (zones.get(entry.zoneId) ?? null)
          : null,
      };
      const hierarchy = scopeHierarchyError(entry, facts);
      if (hierarchy) {
        throw unprocessable(hierarchy);
      }
    }
  }

  private async insertScopes(
    manager: EntityManager,
    campaignId: string,
    entries: readonly CampaignScopeInputDto[],
    actor: AuthenticatedUser,
  ): Promise<void> {
    await manager.insert(
      CampaignScope,
      entries.map((entry) => ({
        campagneId: campaignId,
        siteId: entry.siteId,
        localisationId: entry.localisationId ?? null,
        zoneId: entry.zoneId ?? null,
        createdBy: actor.userId,
        updatedBy: actor.userId,
      })),
    );
  }

  /**
   * Agents must be active, allowed to scan, and their zone must lie inside the
   * perimeter already stored for the campaign.
   */
  private async assertAgents(
    manager: EntityManager,
    campaignId: string,
    entries: readonly CampaignAgentInputDto[],
  ): Promise<void> {
    const userIds = [...new Set(entries.map((entry) => entry.userId))];
    const active = await manager.query<{ id: string }[]>(
      `SELECT id FROM users WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL AND actif = true`,
      [userIds],
    );
    const known = new Set(active.map((user) => user.id));
    for (const userId of userIds) {
      if (!known.has(userId)) {
        throw unprocessable('Un agent doit être un utilisateur actif.', {
          code: 'AGENT_INTROUVABLE',
          userId,
        });
      }
      const context = await this.authorization.getContext(userId);
      if (!context?.permissions.has(SCAN_PERMISSION)) {
        throw unprocessable(
          'Cet utilisateur n’a pas le droit de scanner des biens.',
          { code: 'AGENT_SANS_DROIT_DE_SCAN', userId },
        );
      }
    }
    const zoneIds = [
      ...new Set(entries.flatMap((entry) => entry.zoneId ?? [])),
    ];
    if (zoneIds.length === 0) {
      return;
    }
    const inside = await manager.query<{ id: string }[]>(
      `SELECT z.id FROM zones z
       INNER JOIN localisations l ON l.id = z.localisation_id
       WHERE z.id = ANY($1::uuid[]) AND z.deleted_at IS NULL
         AND EXISTS (
           SELECT 1 FROM campagnes_perimetres p
           WHERE p.campagne_id = $2 AND ${perimeterMatchSql('p', 'l', 'z')}
         )`,
      [zoneIds, campaignId],
    );
    const valid = new Set(inside.map((zone) => zone.id));
    for (const zoneId of zoneIds) {
      if (!valid.has(zoneId)) {
        throw unprocessable(
          'La zone d’un agent doit appartenir au périmètre de la campagne.',
          { code: 'ZONE_HORS_PERIMETRE', zoneId },
        );
      }
    }
  }

  private async insertAgents(
    manager: EntityManager,
    campaignId: string,
    entries: readonly CampaignAgentInputDto[],
    actor: AuthenticatedUser,
  ): Promise<void> {
    await manager.insert(
      CampaignAgent,
      entries.map((entry) => ({
        campagneId: campaignId,
        userId: entry.userId,
        zoneId: entry.zoneId ?? null,
        roleCampagne: entry.roleCampagne,
        createdBy: actor.userId,
        updatedBy: actor.userId,
      })),
    );
  }

  /** A new perimeter must still contain the zone of every agent already assigned. */
  private async assertAgentZonesInsideScopes(
    manager: EntityManager,
    campaignId: string,
  ): Promise<void> {
    const [orphan] = await manager.query<{ zoneId: string }[]>(
      `SELECT a.zone_id AS "zoneId" FROM campagnes_agents a
       INNER JOIN zones z ON z.id = a.zone_id
       INNER JOIN localisations l ON l.id = z.localisation_id
       WHERE a.campagne_id = $1
         AND NOT EXISTS (
           SELECT 1 FROM campagnes_perimetres p
           WHERE p.campagne_id = $1 AND ${perimeterMatchSql('p', 'l', 'z')}
         )
       LIMIT 1`,
      [campaignId],
    );
    if (orphan) {
      throw unprocessable(
        'Ce périmètre exclut la zone d’un agent déjà affecté : modifiez d’abord les agents.',
        { code: 'ZONE_HORS_PERIMETRE', zoneId: orphan.zoneId },
      );
    }
  }
}
