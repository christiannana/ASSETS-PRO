import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Paginated,
  paginateQuery,
} from '../../common/pagination/pagination.util';
import {
  assertParentMoveAllowed,
  assertParentNotDeleted,
  assertUnused,
  assertVisibleSite,
  insertId,
} from '../../common/referentials/guards';
import { conflict, notFound } from '../../common/referentials/http';
import {
  applyEquals,
  applySearch,
  applySiteScope,
} from '../../common/referentials/query';
import {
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
      .innerJoin('zone.site', 'site')
      .andWhere('site.deletedAt IS NULL');
    applySiteScope(qb, scope, 'zone.siteId');
    applyEquals(qb, 'zone.siteId', 'siteId', query.siteId);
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
    await assertVisibleSite(this.zones.manager, scope, dto.siteId);
    const id = await insertId(this.zones, {
      code: dto.code,
      nom: dto.nom,
      siteId: dto.siteId,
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
    if (dto.siteId !== undefined && dto.siteId !== current.siteId) {
      const scope = await this.siteScope.getScope(actor.userId);
      await assertVisibleSite(this.zones.manager, scope, dto.siteId);
      await assertParentMoveAllowed(this.zones.manager, 'zone', id);
    }
    await this.zones.update(
      { id },
      {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.nom !== undefined ? { nom: dto.nom } : {}),
        ...(dto.siteId !== undefined ? { siteId: dto.siteId } : {}),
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
    const scope = await this.siteScope.getScope(actor.userId);
    if (!canAccessSite(scope, zone.siteId)) {
      throw notFound('Zone introuvable.');
    }
    if (zone.deletedAt === null) {
      throw conflict('DEJA_ACTIF', "Cette ressource n'est pas supprimée.");
    }
    await assertParentNotDeleted(this.zones.manager, 'sites', zone.siteId);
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
      .innerJoin('zone.site', 'site')
      .where('zone.id = :id', { id })
      .andWhere('site.deletedAt IS NULL');
    applySiteScope(qb, scope, 'zone.siteId');
    const zone = await qb.getOne();
    if (!zone) {
      throw notFound('Zone introuvable.');
    }
    return zone;
  }
}
