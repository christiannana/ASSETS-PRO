import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Paginated,
  paginateQuery,
} from '../../common/pagination/pagination.util';
import { assertUnused, insertId } from '../../common/referentials/guards';
import { conflict, notFound } from '../../common/referentials/http';
import { applyEquals, applySearch } from '../../common/referentials/query';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  AssetFamiliesQueryDto,
  CreateAssetFamilyDto,
  UpdateAssetFamilyDto,
} from './dto/asset-family.dto';
import { AssetFamily } from './entities/asset-family.entity';
import {
  AssetFamilyResponse,
  toAssetFamilyResponse,
} from './asset-family.mapper';

@Injectable()
export class AssetFamiliesService {
  constructor(
    @InjectRepository(AssetFamily)
    private readonly families: Repository<AssetFamily>,
  ) {}

  findAll(
    query: AssetFamiliesQueryDto,
  ): Promise<Paginated<AssetFamilyResponse>> {
    const qb = this.families.createQueryBuilder('famille');
    applySearch(qb, 'famille', ['code', 'libelle'], query.search);
    applyEquals(qb, 'famille.nature', 'nature', query.nature);
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          code: 'famille.code',
          libelle: 'famille.libelle',
          nature: 'famille.nature',
          createdAt: 'famille.createdAt',
        },
        defaultSort: [{ column: 'famille.code', direction: 'ASC' }],
      },
      toAssetFamilyResponse,
    );
  }

  async findOne(id: string): Promise<AssetFamilyResponse> {
    return toAssetFamilyResponse(await this.getOrFail(id));
  }

  async create(
    dto: CreateAssetFamilyDto,
    actor: AuthenticatedUser,
  ): Promise<AssetFamilyResponse> {
    const id = await insertId(this.families, {
      code: dto.code,
      libelle: dto.libelle,
      description: dto.description ?? null,
      nature: dto.nature,
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    return toAssetFamilyResponse(await this.families.findOneByOrFail({ id }));
  }

  async update(
    id: string,
    dto: UpdateAssetFamilyDto,
    actor: AuthenticatedUser,
  ): Promise<AssetFamilyResponse> {
    await this.getOrFail(id);
    await this.families.update(
      { id },
      {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.libelle !== undefined ? { libelle: dto.libelle } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.nature !== undefined ? { nature: dto.nature } : {}),
        updatedBy: actor.userId,
      },
    );
    return toAssetFamilyResponse(await this.families.findOneByOrFail({ id }));
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.getOrFail(id);
    await assertUnused(this.families.manager, 'famille', id);
    await this.families.update(
      { id },
      { deletedAt: new Date(), updatedBy: actor.userId },
    );
  }

  async restore(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<AssetFamilyResponse> {
    const family = await this.families.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!family) {
      throw notFound('Famille de biens introuvable.');
    }
    if (family.deletedAt === null) {
      throw conflict('DEJA_ACTIF', "Cette ressource n'est pas supprimée.");
    }
    family.deletedAt = null;
    family.updatedBy = actor.userId;
    await this.families.save(family);
    return toAssetFamilyResponse(family);
  }

  private async getOrFail(id: string): Promise<AssetFamily> {
    const family = await this.families.findOneBy({ id });
    if (!family) {
      throw notFound('Famille de biens introuvable.');
    }
    return family;
  }
}
