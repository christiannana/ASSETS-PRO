import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DepreciationMethod } from '../../common/enums/depreciation-method.enum';
import {
  Paginated,
  paginateQuery,
} from '../../common/pagination/pagination.util';
import { categoryDepreciationError } from '../../common/referentials/category-rules';
import {
  assertActiveParent,
  assertParentMoveAllowed,
  assertParentNotDeleted,
  assertUnused,
  insertId,
} from '../../common/referentials/guards';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../common/referentials/http';
import { applyEquals, applySearch } from '../../common/referentials/query';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  AssetCategoryResponse,
  toAssetCategoryResponse,
  toRate,
} from './asset-category.mapper';
import {
  AssetCategoriesQueryDto,
  CreateAssetCategoryDto,
  UpdateAssetCategoryDto,
} from './dto/asset-category.dto';
import { AssetCategory } from './entities/asset-category.entity';

@Injectable()
export class AssetCategoriesService {
  constructor(
    @InjectRepository(AssetCategory)
    private readonly categories: Repository<AssetCategory>,
  ) {}

  findAll(
    query: AssetCategoriesQueryDto,
  ): Promise<Paginated<AssetCategoryResponse>> {
    const qb = this.categories.createQueryBuilder('categorie');
    applySearch(
      qb,
      'categorie',
      ['code', 'libelle', 'prefixeCode'],
      query.search,
    );
    applyEquals(qb, 'categorie.familleId', 'familleId', query.familleId);
    if (query.amortissable !== undefined) {
      qb.andWhere('categorie.amortissable = :amortissable', {
        amortissable: query.amortissable,
      });
    }
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          code: 'categorie.code',
          libelle: 'categorie.libelle',
          prefixeCode: 'categorie.prefixeCode',
          createdAt: 'categorie.createdAt',
        },
        defaultSort: [{ column: 'categorie.code', direction: 'ASC' }],
      },
      toAssetCategoryResponse,
    );
  }

  async findOne(id: string): Promise<AssetCategoryResponse> {
    return toAssetCategoryResponse(await this.getOrFail(id));
  }

  async create(
    dto: CreateAssetCategoryDto,
    actor: AuthenticatedUser,
  ): Promise<AssetCategoryResponse> {
    await assertActiveParent(
      this.categories.manager,
      'famille_biens',
      dto.familleId,
      'La famille de biens est introuvable.',
    );
    const amortissable = dto.amortissable ?? true;
    const mode =
      dto.modeAmortissementDefaut ??
      (amortissable
        ? DepreciationMethod.LINEAIRE
        : DepreciationMethod.NON_AMORTISSABLE);
    this.assertDepreciation(
      amortissable,
      mode,
      dto.dureeAmortissementDefautMois ?? null,
      dto.tauxDefaut ?? null,
    );
    const id = await insertId(this.categories, {
      code: dto.code,
      libelle: dto.libelle,
      familleId: dto.familleId,
      prefixeCode: dto.prefixeCode,
      amortissable,
      modeAmortissementDefaut: mode,
      dureeAmortissementDefautMois: dto.dureeAmortissementDefautMois ?? null,
      tauxDefaut: toRate(dto.tauxDefaut),
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    return toAssetCategoryResponse(
      await this.categories.findOneByOrFail({ id }),
    );
  }

  async update(
    id: string,
    dto: UpdateAssetCategoryDto,
    actor: AuthenticatedUser,
  ): Promise<AssetCategoryResponse> {
    const current = await this.getOrFail(id);
    if (dto.familleId !== undefined && dto.familleId !== current.familleId) {
      await assertActiveParent(
        this.categories.manager,
        'famille_biens',
        dto.familleId,
        'La famille de biens est introuvable.',
      );
      await assertParentMoveAllowed(this.categories.manager, 'categorie', id);
    }
    const amortissable = dto.amortissable ?? current.amortissable;
    const mode = dto.modeAmortissementDefaut ?? current.modeAmortissementDefaut;
    const duree =
      dto.dureeAmortissementDefautMois !== undefined
        ? dto.dureeAmortissementDefautMois
        : current.dureeAmortissementDefautMois;
    const taux =
      dto.tauxDefaut !== undefined
        ? dto.tauxDefaut
        : current.tauxDefaut === null
          ? null
          : Number(current.tauxDefaut);
    this.assertDepreciation(amortissable, mode, duree, taux);
    await this.categories.update(
      { id },
      {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.libelle !== undefined ? { libelle: dto.libelle } : {}),
        ...(dto.familleId !== undefined ? { familleId: dto.familleId } : {}),
        ...(dto.prefixeCode !== undefined
          ? { prefixeCode: dto.prefixeCode }
          : {}),
        ...(dto.amortissable !== undefined
          ? { amortissable: dto.amortissable }
          : {}),
        ...(dto.modeAmortissementDefaut !== undefined
          ? { modeAmortissementDefaut: dto.modeAmortissementDefaut }
          : {}),
        ...(dto.dureeAmortissementDefautMois !== undefined
          ? { dureeAmortissementDefautMois: dto.dureeAmortissementDefautMois }
          : {}),
        ...(dto.tauxDefaut !== undefined
          ? { tauxDefaut: toRate(dto.tauxDefaut) }
          : {}),
        updatedBy: actor.userId,
      },
    );
    return toAssetCategoryResponse(
      await this.categories.findOneByOrFail({ id }),
    );
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.getOrFail(id);
    await assertUnused(this.categories.manager, 'categorie', id);
    await this.categories.update(
      { id },
      { deletedAt: new Date(), updatedBy: actor.userId },
    );
  }

  async restore(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<AssetCategoryResponse> {
    const category = await this.categories.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!category) {
      throw notFound('Catégorie de biens introuvable.');
    }
    if (category.deletedAt === null) {
      throw conflict('DEJA_ACTIF', "Cette ressource n'est pas supprimée.");
    }
    await assertParentNotDeleted(
      this.categories.manager,
      'famille_biens',
      category.familleId,
    );
    category.deletedAt = null;
    category.updatedBy = actor.userId;
    await this.categories.save(category);
    return toAssetCategoryResponse(category);
  }

  private assertDepreciation(
    amortissable: boolean,
    mode: DepreciationMethod,
    duree: number | null,
    taux: number | null,
  ): void {
    const message = categoryDepreciationError({
      amortissable,
      mode,
      dureeMois: duree,
      taux,
    });
    if (message) {
      throw unprocessable(message);
    }
  }

  private async getOrFail(id: string): Promise<AssetCategory> {
    const category = await this.categories.findOneBy({ id });
    if (!category) {
      throw notFound('Catégorie de biens introuvable.');
    }
    return category;
  }
}
