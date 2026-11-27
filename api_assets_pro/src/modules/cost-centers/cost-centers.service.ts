import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Paginated,
  paginateQuery,
} from '../../common/pagination/pagination.util';
import { assertUnused, insertId } from '../../common/referentials/guards';
import { conflict, notFound } from '../../common/referentials/http';
import { applyActif, applySearch } from '../../common/referentials/query';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  CostCentersQueryDto,
  CreateCostCenterDto,
  UpdateCostCenterDto,
} from './dto/cost-center.dto';
import { CostCenter } from './entities/cost-center.entity';
import { CostCenterResponse, toCostCenterResponse } from './cost-center.mapper';

@Injectable()
export class CostCentersService {
  constructor(
    @InjectRepository(CostCenter)
    private readonly centers: Repository<CostCenter>,
  ) {}

  findAll(query: CostCentersQueryDto): Promise<Paginated<CostCenterResponse>> {
    const qb = this.centers.createQueryBuilder('centre');
    applySearch(qb, 'centre', ['code', 'libelle'], query.search);
    applyActif(qb, 'centre', query.actif);
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          code: 'centre.code',
          libelle: 'centre.libelle',
          actif: 'centre.actif',
          createdAt: 'centre.createdAt',
        },
        defaultSort: [{ column: 'centre.code', direction: 'ASC' }],
      },
      toCostCenterResponse,
    );
  }

  async findOne(id: string): Promise<CostCenterResponse> {
    return toCostCenterResponse(await this.getOrFail(id));
  }

  async create(
    dto: CreateCostCenterDto,
    actor: AuthenticatedUser,
  ): Promise<CostCenterResponse> {
    const id = await insertId(this.centers, {
      code: dto.code,
      libelle: dto.libelle,
      actif: dto.actif ?? true,
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    return toCostCenterResponse(await this.centers.findOneByOrFail({ id }));
  }

  async update(
    id: string,
    dto: UpdateCostCenterDto,
    actor: AuthenticatedUser,
  ): Promise<CostCenterResponse> {
    await this.getOrFail(id);
    await this.centers.update(
      { id },
      {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.libelle !== undefined ? { libelle: dto.libelle } : {}),
        ...(dto.actif !== undefined ? { actif: dto.actif } : {}),
        updatedBy: actor.userId,
      },
    );
    return toCostCenterResponse(await this.centers.findOneByOrFail({ id }));
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.getOrFail(id);
    await assertUnused(this.centers.manager, 'centre-cout', id);
    await this.centers.update(
      { id },
      { deletedAt: new Date(), updatedBy: actor.userId },
    );
  }

  async restore(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<CostCenterResponse> {
    const center = await this.centers.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!center) {
      throw notFound('Centre de coûts introuvable.');
    }
    if (center.deletedAt === null) {
      throw conflict('DEJA_ACTIF', "Cette ressource n'est pas supprimée.");
    }
    center.deletedAt = null;
    center.updatedBy = actor.userId;
    await this.centers.save(center);
    return toCostCenterResponse(center);
  }

  private async getOrFail(id: string): Promise<CostCenter> {
    const center = await this.centers.findOneBy({ id });
    if (!center) {
      throw notFound('Centre de coûts introuvable.');
    }
    return center;
  }
}
