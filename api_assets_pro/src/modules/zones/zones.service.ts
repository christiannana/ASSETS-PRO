import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import {
  Paginated,
  paginateQuery,
} from '../../common/pagination/pagination.util';
import {
  assertParentMoveAllowed,
  assertParentNotDeleted,
  assertUnused,
  insertId,
} from '../../common/referentials/guards';
import { conflict, notFound } from '../../common/referentials/http';
import {
  applyEquals,
  applySearch,
  applySiteScope,
} from '../../common/referentials/query';
import {
  SiteScope,
  SiteScopeService,
  canAccessSite,
} from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { CreateZoneDto, UpdateZoneDto, ZonesQueryDto } from './dto/zone.dto';
import { Zone } from './entities/zone.entity';
import { ZoneResponse, toZoneResponse } from './zone.mapper';

@Injectable()
export class ZonesService {
  constructor(
    @InjectRepository(Zone)
    private readonly zones: Repository<Zone>,
    private readonly siteScope: SiteScopeService,
  ) {}

  async findAll(
    query: ZonesQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Paginated<ZoneResponse>> {
    const scope = await this.siteScope.getScope(actor.userId);
    const qb = this.zones
      .createQueryBuilder('zone')
      .innerJoin('zone.localisation', 'localisation')
      .andWhere('localisation.deletedAt IS NULL');
    applySiteScope(qb, scope, 'localisation.siteId');
    applyEquals(
      qb,
      'zone.localisationId',
      'localisationId',
      query.localisationId,
    );
    applyEquals(qb, 'localisation.siteId', 'siteId', query.siteId);
    applySearch(qb, 'zone', ['code', 'nom'], query.search);
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          code: 'zone.code',
          nom: 'zone.nom',
          createdAt: 'zone.createdAt',
        },
        defaultSort: [{ column: 'zone.code', direction: 'ASC' }],
      },
      toZoneResponse,
    );
  }

  async findOne(id: string, actor: AuthenticatedUser): Promise<ZoneResponse> {
    return toZoneResponse(await this.getVisible(id, actor));
  }

  async create(
    dto: CreateZoneDto,
    actor: AuthenticatedUser,
  ): Promise<ZoneResponse> {
    const scope = await this.siteScope.getScope(actor.userId);
    await this.assertVisibleLocation(scope, dto.localisationId);
    const id = await insertId(this.zones, {
      code: dto.code,
      nom: dto.nom,
      localisationId: dto.localisationId,
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    return toZoneResponse(await this.zones.findOneByOrFail({ id }));
  }

  async update(
    id: string,
    dto: UpdateZoneDto,
    actor: AuthenticatedUser,
  ): Promise<ZoneResponse> {
    const current = await this.getVisible(id, actor);
    if (
      dto.localisationId !== undefined &&
      dto.localisationId !== current.localisationId
    ) {
      const scope = await this.siteScope.getScope(actor.userId);
      await this.assertVisibleLocation(scope, dto.localisationId);
      await assertParentMoveAllowed(this.zones.manager, 'zone', id);
    }
    await this.zones.update(
      { id },
      {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.nom !== undefined ? { nom: dto.nom } : {}),
        ...(dto.localisationId !== undefined
          ? { localisationId: dto.localisationId }
          : {}),
        updatedBy: actor.userId,
      },
    );
    return toZoneResponse(await this.zones.findOneByOrFail({ id }));
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.getVisible(id, actor);
    await assertUnused(this.zones.manager, 'zone', id);
    await this.zones.update(
      { id },
      { deletedAt: new Date(), updatedBy: actor.userId },
    );
  }

  async restore(id: string, actor: AuthenticatedUser): Promise<ZoneResponse> {
    const zone = await this.zones.findOne({ where: { id }, withDeleted: true });
    if (!zone) {
      throw notFound('Zone introuvable.');
    }
    const siteId = await this.siteIdOfLocation(zone.localisationId);
    const scope = await this.siteScope.getScope(actor.userId);
    if (!siteId || !canAccessSite(scope, siteId)) {
      throw notFound('Zone introuvable.');
    }
    if (zone.deletedAt === null) {
      throw conflict('DEJA_ACTIF', "Cette ressource n'est pas supprimée.");
    }
    await assertParentNotDeleted(
      this.zones.manager,
      'localisations',
      zone.localisationId,
    );
    zone.deletedAt = null;
    zone.updatedBy = actor.userId;
    await this.zones.save(zone);
    return toZoneResponse(zone);
  }

  private async getVisible(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<Zone> {
    const scope = await this.siteScope.getScope(actor.userId);
    const qb = this.zones
      .createQueryBuilder('zone')
      .innerJoin('zone.localisation', 'localisation')
      .where('zone.id = :id', { id })
      .andWhere('localisation.deletedAt IS NULL');
    applySiteScope(qb, scope, 'localisation.siteId');
    const zone = await qb.getOne();
    if (!zone) {
      throw notFound('Zone introuvable.');
    }
    return zone;
  }

  private async assertVisibleLocation(
    scope: SiteScope,
    localisationId: string,
  ): Promise<void> {
    const siteId = await this.siteIdOfLocation(localisationId, true);
    if (!siteId || !canAccessSite(scope, siteId)) {
      throw notFound('Localisation introuvable.');
    }
  }

  private async siteIdOfLocation(
    localisationId: string,
    activeOnly = false,
  ): Promise<string | null> {
    return siteIdOfLocation(this.zones.manager, localisationId, activeOnly);
  }
}

async function siteIdOfLocation(
  manager: EntityManager,
  localisationId: string,
  activeOnly: boolean,
): Promise<string | null> {
  const [row] = await manager.query<{ siteId: string }[]>(
    `SELECT site_id AS "siteId"
     FROM localisations
     WHERE id = $1 ${activeOnly ? 'AND deleted_at IS NULL' : ''}`,
    [localisationId],
  );
  return row?.siteId ?? null;
}
