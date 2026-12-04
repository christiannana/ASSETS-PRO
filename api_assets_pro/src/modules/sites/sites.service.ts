import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Paginated,
  paginateQuery,
} from '../../common/pagination/pagination.util';
import { conflict, notFound } from '../../common/referentials/http';
import { assertUnused } from '../../common/referentials/guards';
import {
  applyActif,
  applySearch,
  applySiteScope,
} from '../../common/referentials/query';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { AuthorizationService } from '../auth/authorization/authorization.service';
import { SiteScopeService } from '../auth/authorization/site-scope.service';
import { CreateSiteDto, UpdateSiteDto, SitesQueryDto } from './dto/site.dto';
import { Site } from './entities/site.entity';
import {
  SiteResponse,
  SiteTree,
  TreePlace,
  TreeZone,
  toCoordinate,
  toSiteResponse,
} from './site.mapper';

interface DescendantRow {
  zoneId: string;
  zoneCode: string;
  zoneNom: string;
  emplacementId: string | null;
  emplacementCode: string | null;
  emplacementNom: string | null;
  emplacementType: string | null;
}

@Injectable()
export class SitesService {
  constructor(
    @InjectRepository(Site)
    private readonly sites: Repository<Site>,
    private readonly siteScope: SiteScopeService,
    private readonly authorization: AuthorizationService,
  ) {}

  async findAll(
    query: SitesQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Paginated<SiteResponse>> {
    const scope = await this.siteScope.getScope(actor.userId);
    const qb = this.sites.createQueryBuilder('site');
    applySiteScope(qb, scope, 'site.id');
    applySearch(qb, 'site', ['code', 'nom', 'ville'], query.search);
    applyActif(qb, 'site', query.actif);
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          code: 'site.code',
          nom: 'site.nom',
          ville: 'site.ville',
          pays: 'site.pays',
          actif: 'site.actif',
          createdAt: 'site.createdAt',
        },
        defaultSort: [{ column: 'site.code', direction: 'ASC' }],
      },
      toSiteResponse,
    );
  }

  async findOne(id: string, actor: AuthenticatedUser): Promise<SiteResponse> {
    return toSiteResponse(await this.getVisible(id, actor));
  }

  async create(
    dto: CreateSiteDto,
    actor: AuthenticatedUser,
  ): Promise<SiteResponse> {
    const id = await this.sites.manager.transaction(async (tx) => {
      const result = await tx.insert(Site, {
        code: dto.code,
        nom: dto.nom,
        adresse: dto.adresse ?? null,
        ville: dto.ville ?? null,
        pays: dto.pays ?? null,
        latitude: toCoordinate(dto.latitude),
        longitude: toCoordinate(dto.longitude),
        actif: dto.actif ?? true,
        createdBy: actor.userId,
        updatedBy: actor.userId,
      });
      const siteId = (result.identifiers[0] as { id: string }).id;
      if (!actor.isAdmin) {
        await tx.query(
          `INSERT INTO users_sites (user_id, site_id) VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [actor.userId, siteId],
        );
      }
      return siteId;
    });
    this.authorization.invalidateUser(actor.userId);
    return toSiteResponse(await this.sites.findOneByOrFail({ id }));
  }

  async update(
    id: string,
    dto: UpdateSiteDto,
    actor: AuthenticatedUser,
  ): Promise<SiteResponse> {
    await this.getVisible(id, actor);
    await this.sites.update(
      { id },
      {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.nom !== undefined ? { nom: dto.nom } : {}),
        ...(dto.adresse !== undefined ? { adresse: dto.adresse } : {}),
        ...(dto.ville !== undefined ? { ville: dto.ville } : {}),
        ...(dto.pays !== undefined ? { pays: dto.pays } : {}),
        ...(dto.latitude !== undefined
          ? { latitude: toCoordinate(dto.latitude) }
          : {}),
        ...(dto.longitude !== undefined
          ? { longitude: toCoordinate(dto.longitude) }
          : {}),
        ...(dto.actif !== undefined ? { actif: dto.actif } : {}),
        updatedBy: actor.userId,
      },
    );
    return toSiteResponse(await this.sites.findOneByOrFail({ id }));
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.getVisible(id, actor);
    await assertUnused(this.sites.manager, 'site', id);
    await this.sites.update(
      { id },
      { deletedAt: new Date(), updatedBy: actor.userId },
    );
  }

  async restore(id: string, actor: AuthenticatedUser): Promise<SiteResponse> {
    const site = await this.sites.findOne({ where: { id }, withDeleted: true });
    if (!site) {
      throw notFound('Site introuvable.');
    }
    const scope = await this.siteScope.getScope(actor.userId);
    if (!scope.tous && !scope.siteIds.includes(site.id)) {
      throw notFound('Site introuvable.');
    }
    if (site.deletedAt === null) {
      throw conflict('DEJA_ACTIF', "Cette ressource n'est pas supprimée.");
    }
    site.deletedAt = null;
    site.updatedBy = actor.userId;
    await this.sites.save(site);
    return toSiteResponse(site);
  }

  /** Site, zones and places in two queries. */
  async tree(id: string, actor: AuthenticatedUser): Promise<SiteTree> {
    const scope = await this.siteScope.getScope(actor.userId);
    const [site] = await this.sites.manager.query<
      { id: string; code: string; nom: string }[]
    >(
      `/* arborescence-site */
       SELECT id, code, nom
       FROM sites
       WHERE id = $1
         AND deleted_at IS NULL
         AND ($2::boolean OR id = ANY($3::uuid[]))`,
      [id, scope.tous, scope.tous ? [] : [...scope.siteIds]],
    );
    if (!site) {
      throw notFound('Site introuvable.');
    }
    const descendants = await this.sites.manager.query<DescendantRow[]>(
      `/* arborescence-descendants */
       SELECT z.id AS "zoneId",
              z.code AS "zoneCode",
              z.nom AS "zoneNom",
              e.id AS "emplacementId",
              e.code AS "emplacementCode",
              e.nom AS "emplacementNom",
              e.type AS "emplacementType"
       FROM zones z
       LEFT JOIN emplacements e
         ON e.zone_id = z.id AND e.deleted_at IS NULL
       WHERE z.deleted_at IS NULL
         AND z.site_id = $1
       ORDER BY z.code ASC, e.code ASC`,
      [id],
    );
    return assembleTree(site, descendants);
  }

  private async getVisible(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<Site> {
    const scope = await this.siteScope.getScope(actor.userId);
    const qb = this.sites
      .createQueryBuilder('site')
      .where('site.id = :id', { id });
    applySiteScope(qb, scope, 'site.id');
    const site = await qb.getOne();
    if (!site) {
      throw notFound('Site introuvable.');
    }
    return site;
  }
}

function assembleTree(
  site: { id: string; code: string; nom: string },
  descendants: DescendantRow[],
): SiteTree {
  const zones: TreeZone[] = [];
  const zoneById = new Map<string, TreeZone>();
  for (const row of descendants) {
    let zone = zoneById.get(row.zoneId);
    if (!zone) {
      zone = {
        id: row.zoneId,
        code: row.zoneCode,
        nom: row.zoneNom,
        type: null,
        nombreEnfants: 0,
        emplacements: [],
      };
      zoneById.set(row.zoneId, zone);
      zones.push(zone);
    }
    if (row.emplacementId && row.emplacementCode && row.emplacementNom) {
      const place: TreePlace = {
        id: row.emplacementId,
        code: row.emplacementCode,
        nom: row.emplacementNom,
        type: row.emplacementType ?? 'AUTRE',
        nombreEnfants: 0,
      };
      zone.emplacements.push(place);
      zone.nombreEnfants = zone.emplacements.length;
    }
  }
  return {
    id: site.id,
    code: site.code,
    nom: site.nom,
    type: null,
    nombreEnfants: zones.length,
    zones,
  };
}
