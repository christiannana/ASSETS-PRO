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
import { PlaceType } from './enums/place-type.enum';
import {
  CreatePlaceDto,
  PlacesQueryDto,
  UpdatePlaceDto,
} from './dto/place.dto';
import { Place } from './entities/place.entity';
import { PlaceResponse, toPlaceResponse } from './place.mapper';

@Injectable()
export class PlacesService {
  constructor(
    @InjectRepository(Place)
    private readonly places: Repository<Place>,
    private readonly siteScope: SiteScopeService,
  ) {}

  async findAll(
    query: PlacesQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Paginated<PlaceResponse>> {
    const scope = await this.siteScope.getScope(actor.userId);
    const qb = this.places
      .createQueryBuilder('emplacement')
      .innerJoin('emplacement.zone', 'zone')
      .innerJoin('zone.localisation', 'localisation')
      .andWhere('zone.deletedAt IS NULL')
      .andWhere('localisation.deletedAt IS NULL');
    applySiteScope(qb, scope, 'localisation.siteId');
    applyEquals(qb, 'emplacement.zoneId', 'zoneId', query.zoneId);
    applyEquals(
      qb,
      'zone.localisationId',
      'localisationId',
      query.localisationId,
    );
    applyEquals(qb, 'localisation.siteId', 'siteId', query.siteId);
    applyEquals(qb, 'emplacement.type', 'type', query.type);
    applySearch(qb, 'emplacement', ['code', 'nom'], query.search);
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          code: 'emplacement.code',
          nom: 'emplacement.nom',
          type: 'emplacement.type',
          capacite: 'emplacement.capacite',
          createdAt: 'emplacement.createdAt',
        },
        defaultSort: [{ column: 'emplacement.code', direction: 'ASC' }],
      },
      toPlaceResponse,
    );
  }

  async findOne(id: string, actor: AuthenticatedUser): Promise<PlaceResponse> {
    return toPlaceResponse(await this.getVisible(id, actor));
  }

  async create(
    dto: CreatePlaceDto,
    actor: AuthenticatedUser,
  ): Promise<PlaceResponse> {
    const scope = await this.siteScope.getScope(actor.userId);
    await this.assertVisibleZone(scope, dto.zoneId);
    const id = await insertId(this.places, {
      code: dto.code,
      nom: dto.nom,
      type: dto.type ?? PlaceType.BUREAU,
      zoneId: dto.zoneId,
      capacite: dto.capacite ?? null,
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    return toPlaceResponse(await this.places.findOneByOrFail({ id }));
  }

  async update(
    id: string,
    dto: UpdatePlaceDto,
    actor: AuthenticatedUser,
  ): Promise<PlaceResponse> {
    const current = await this.getVisible(id, actor);
    if (dto.zoneId !== undefined && dto.zoneId !== current.zoneId) {
      const scope = await this.siteScope.getScope(actor.userId);
      await this.assertVisibleZone(scope, dto.zoneId);
      await assertParentMoveAllowed(this.places.manager, 'emplacement', id);
    }
    await this.places.update(
      { id },
      {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.nom !== undefined ? { nom: dto.nom } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.zoneId !== undefined ? { zoneId: dto.zoneId } : {}),
        ...(dto.capacite !== undefined ? { capacite: dto.capacite } : {}),
        updatedBy: actor.userId,
      },
    );
    return toPlaceResponse(await this.places.findOneByOrFail({ id }));
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.getVisible(id, actor);
    await assertUnused(this.places.manager, 'emplacement', id);
    await this.places.update(
      { id },
      { deletedAt: new Date(), updatedBy: actor.userId },
    );
  }

  async restore(id: string, actor: AuthenticatedUser): Promise<PlaceResponse> {
    const place = await this.places.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!place) {
      throw notFound('Emplacement introuvable.');
    }
    const siteId = await this.siteIdOfZone(place.zoneId, false);
    const scope = await this.siteScope.getScope(actor.userId);
    if (!siteId || !canAccessSite(scope, siteId)) {
      throw notFound('Emplacement introuvable.');
    }
    if (place.deletedAt === null) {
      throw conflict('DEJA_ACTIF', "Cette ressource n'est pas supprimée.");
    }
    await assertParentNotDeleted(this.places.manager, 'zones', place.zoneId);
    place.deletedAt = null;
    place.updatedBy = actor.userId;
    await this.places.save(place);
    return toPlaceResponse(place);
  }

  private async getVisible(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<Place> {
    const scope = await this.siteScope.getScope(actor.userId);
    const qb = this.places
      .createQueryBuilder('emplacement')
      .innerJoin('emplacement.zone', 'zone')
      .innerJoin('zone.localisation', 'localisation')
      .where('emplacement.id = :id', { id })
      .andWhere('zone.deletedAt IS NULL')
      .andWhere('localisation.deletedAt IS NULL');
    applySiteScope(qb, scope, 'localisation.siteId');
    const place = await qb.getOne();
    if (!place) {
      throw notFound('Emplacement introuvable.');
    }
    return place;
  }

  private async assertVisibleZone(
    scope: SiteScope,
    zoneId: string,
  ): Promise<void> {
    const siteId = await this.siteIdOfZone(zoneId, true);
    if (!siteId || !canAccessSite(scope, siteId)) {
      throw notFound('Zone introuvable.');
    }
  }

  private async siteIdOfZone(
    zoneId: string,
    activeOnly: boolean,
  ): Promise<string | null> {
    const [row] = await this.places.manager.query<{ siteId: string }[]>(
      `SELECT l.site_id AS "siteId"
       FROM zones z
       INNER JOIN localisations l ON l.id = z.localisation_id
       WHERE z.id = $1
         ${activeOnly ? 'AND z.deleted_at IS NULL AND l.deleted_at IS NULL' : ''}`,
      [zoneId],
    );
    return row?.siteId ?? null;
  }
}
