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
import { LocationType } from './enums/location-type.enum';
import {
  CreateLocationDto,
  LocationsQueryDto,
  UpdateLocationDto,
} from './dto/location.dto';
import { Location } from './entities/location.entity';
import { LocationResponse, toLocationResponse } from './location.mapper';

@Injectable()
export class LocationsService {
  constructor(
    @InjectRepository(Location)
    private readonly locations: Repository<Location>,
    private readonly siteScope: SiteScopeService,
  ) {}

  async findAll(
    query: LocationsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Paginated<LocationResponse>> {
    const scope = await this.siteScope.getScope(actor.userId);
    const qb = this.locations.createQueryBuilder('localisation');
    applySiteScope(qb, scope, 'localisation.siteId');
    applyEquals(qb, 'localisation.siteId', 'siteId', query.siteId);
    applySearch(qb, 'localisation', ['code', 'nom'], query.search);
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          code: 'localisation.code',
          nom: 'localisation.nom',
          type: 'localisation.type',
          createdAt: 'localisation.createdAt',
        },
        defaultSort: [{ column: 'localisation.code', direction: 'ASC' }],
      },
      toLocationResponse,
    );
  }

  async findOne(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    return toLocationResponse(await this.getVisible(id, actor));
  }

  async create(
    dto: CreateLocationDto,
    actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    const scope = await this.siteScope.getScope(actor.userId);
    await assertVisibleSite(this.locations.manager, scope, dto.siteId);
    const id = await insertId(this.locations, {
      code: dto.code,
      nom: dto.nom,
      type: dto.type ?? LocationType.BATIMENT,
      siteId: dto.siteId,
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    return toLocationResponse(await this.locations.findOneByOrFail({ id }));
  }

  async update(
    id: string,
    dto: UpdateLocationDto,
    actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    const current = await this.getVisible(id, actor);
    if (dto.siteId !== undefined && dto.siteId !== current.siteId) {
      const scope = await this.siteScope.getScope(actor.userId);
      await assertVisibleSite(this.locations.manager, scope, dto.siteId);
      await assertParentMoveAllowed(this.locations.manager, 'localisation', id);
    }
    await this.locations.update(
      { id },
      {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.nom !== undefined ? { nom: dto.nom } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.siteId !== undefined ? { siteId: dto.siteId } : {}),
        updatedBy: actor.userId,
      },
    );
    return toLocationResponse(await this.locations.findOneByOrFail({ id }));
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.getVisible(id, actor);
    await assertUnused(this.locations.manager, 'localisation', id);
    await this.locations.update(
      { id },
      { deletedAt: new Date(), updatedBy: actor.userId },
    );
  }

  async restore(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<LocationResponse> {
    const location = await this.locations.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!location) {
      throw notFound('Localisation introuvable.');
    }
    const scope = await this.siteScope.getScope(actor.userId);
    if (!canAccessSite(scope, location.siteId)) {
      throw notFound('Localisation introuvable.');
    }
    if (location.deletedAt === null) {
      throw conflict('DEJA_ACTIF', "Cette ressource n'est pas supprimée.");
    }
    await assertParentNotDeleted(
      this.locations.manager,
      'sites',
      location.siteId,
    );
    location.deletedAt = null;
    location.updatedBy = actor.userId;
    await this.locations.save(location);
    return toLocationResponse(location);
  }

  private async getVisible(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<Location> {
    const scope = await this.siteScope.getScope(actor.userId);
    const qb = this.locations
      .createQueryBuilder('localisation')
      .where('localisation.id = :id', { id });
    applySiteScope(qb, scope, 'localisation.siteId');
    const location = await qb.getOne();
    if (!location) {
      throw notFound('Localisation introuvable.');
    }
    return location;
  }
}
