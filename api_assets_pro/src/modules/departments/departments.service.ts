import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Paginated,
  paginateQuery,
} from '../../common/pagination/pagination.util';
import {
  assertActiveParent,
  assertNoServiceCycle,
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
import {
  applyActif,
  applyEquals,
  applySearch,
} from '../../common/referentials/query';
import { assertReferencesExist } from '../../database/reference-check';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  DepartmentCostCenterRef,
  DepartmentResponse,
  toDepartmentResponse,
} from './department.mapper';
import {
  CreateDepartmentDto,
  DepartmentsQueryDto,
  ReplaceDepartmentCostCentersDto,
  UpdateDepartmentDto,
} from './dto/department.dto';
import { DepartmentCostCenter } from './entities/department-cost-center.entity';
import { Department } from './entities/department.entity';

@Injectable()
export class DepartmentsService {
  constructor(
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(DepartmentCostCenter)
    private readonly links: Repository<DepartmentCostCenter>,
  ) {}

  findAll(query: DepartmentsQueryDto): Promise<Paginated<DepartmentResponse>> {
    const qb = this.departments.createQueryBuilder('service');
    applySearch(qb, 'service', ['code', 'nom'], query.search);
    applyActif(qb, 'service', query.actif);
    applyEquals(qb, 'service.siteId', 'siteId', query.siteId);
    applyEquals(qb, 'service.parentId', 'parentId', query.parentId);
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          code: 'service.code',
          nom: 'service.nom',
          actif: 'service.actif',
          createdAt: 'service.createdAt',
        },
        defaultSort: [{ column: 'service.code', direction: 'ASC' }],
      },
      (department) => toDepartmentResponse(department),
    );
  }

  async findOne(id: string): Promise<DepartmentResponse> {
    const department = await this.getOrFail(id);
    return toDepartmentResponse(department, await this.costCentersOf(id));
  }

  async create(
    dto: CreateDepartmentDto,
    actor: AuthenticatedUser,
  ): Promise<DepartmentResponse> {
    await this.assertRelations(dto.parentId, dto.responsableId, dto.siteId);
    const id = await insertId(this.departments, {
      code: dto.code,
      nom: dto.nom,
      parentId: dto.parentId ?? null,
      responsableId: dto.responsableId ?? null,
      siteId: dto.siteId ?? null,
      actif: dto.actif ?? true,
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    const created = await this.departments.findOneByOrFail({ id });
    return toDepartmentResponse(created, []);
  }

  async update(
    id: string,
    dto: UpdateDepartmentDto,
    actor: AuthenticatedUser,
  ): Promise<DepartmentResponse> {
    const current = await this.getOrFail(id);
    if (dto.parentId !== undefined && dto.parentId !== current.parentId) {
      if (dto.parentId !== null) {
        await assertActiveParent(
          this.departments.manager,
          'services',
          dto.parentId,
          'Le service parent est introuvable.',
        );
        await assertNoServiceCycle(this.departments.manager, id, dto.parentId);
      }
    }
    if (
      dto.responsableId !== undefined &&
      dto.responsableId !== current.responsableId &&
      dto.responsableId !== null
    ) {
      await this.assertActiveResponsable(dto.responsableId);
    }
    if (dto.siteId !== undefined && dto.siteId !== current.siteId) {
      if (dto.siteId !== null) {
        await assertActiveParent(
          this.departments.manager,
          'sites',
          dto.siteId,
          'Le site est introuvable.',
        );
      }
      await assertParentMoveAllowed(this.departments.manager, 'service', id);
    }
    await this.departments.update(
      { id },
      {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.nom !== undefined ? { nom: dto.nom } : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
        ...(dto.responsableId !== undefined
          ? { responsableId: dto.responsableId }
          : {}),
        ...(dto.siteId !== undefined ? { siteId: dto.siteId } : {}),
        ...(dto.actif !== undefined ? { actif: dto.actif } : {}),
        updatedBy: actor.userId,
      },
    );
    const updated = await this.departments.findOneByOrFail({ id });
    return toDepartmentResponse(updated, await this.costCentersOf(id));
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.getOrFail(id);
    await assertUnused(this.departments.manager, 'service', id);
    await this.departments.update(
      { id },
      { deletedAt: new Date(), updatedBy: actor.userId },
    );
  }

  async restore(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<DepartmentResponse> {
    const department = await this.departments.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!department) {
      throw notFound('Service introuvable.');
    }
    if (department.deletedAt === null) {
      throw conflict('DEJA_ACTIF', "Cette ressource n'est pas supprimée.");
    }
    await assertParentNotDeleted(
      this.departments.manager,
      'services',
      department.parentId,
    );
    department.deletedAt = null;
    department.updatedBy = actor.userId;
    await this.departments.save(department);
    return toDepartmentResponse(department, await this.costCentersOf(id));
  }

  async replaceCostCenters(
    id: string,
    dto: ReplaceDepartmentCostCentersDto,
    actor: AuthenticatedUser,
  ): Promise<DepartmentResponse> {
    await this.getOrFail(id);
    const ids = dto.centres.map((link) => link.centreCoutId);
    if (new Set(ids).size !== ids.length) {
      throw unprocessable(
        'Un centre de coûts ne peut être rattaché qu’une fois au service.',
      );
    }
    if (dto.centres.filter((link) => link.principal).length > 1) {
      throw unprocessable(
        'Un service ne peut avoir qu’un seul centre de coûts principal.',
      );
    }
    await assertReferencesExist(
      this.departments.manager,
      'centres_couts',
      ids,
      'centres',
      'Un ou plusieurs centres de coûts sont introuvables.',
    );
    await this.departments.manager.transaction(async (tx) => {
      await tx.delete(DepartmentCostCenter, { serviceId: id });
      if (dto.centres.length > 0) {
        await tx.insert(
          DepartmentCostCenter,
          dto.centres.map((link) => ({
            serviceId: id,
            centreCoutId: link.centreCoutId,
            principal: link.principal,
          })),
        );
      }
      await tx.update(Department, { id }, { updatedBy: actor.userId });
    });
    const department = await this.departments.findOneByOrFail({ id });
    return toDepartmentResponse(
      department,
      dto.centres.map((link) => ({
        centreCoutId: link.centreCoutId,
        principal: link.principal,
      })),
    );
  }

  private async assertRelations(
    parentId: string | null | undefined,
    responsableId: string | null | undefined,
    siteId: string | null | undefined,
  ): Promise<void> {
    if (parentId) {
      await assertActiveParent(
        this.departments.manager,
        'services',
        parentId,
        'Le service parent est introuvable.',
      );
    }
    if (responsableId) {
      await this.assertActiveResponsable(responsableId);
    }
    if (siteId) {
      await assertActiveParent(
        this.departments.manager,
        'sites',
        siteId,
        'Le site est introuvable.',
      );
    }
  }

  private async assertActiveResponsable(userId: string): Promise<void> {
    const [row] = await this.departments.manager.query<{ id: string }[]>(
      `SELECT id FROM users
       WHERE id = $1 AND deleted_at IS NULL AND actif = true`,
      [userId],
    );
    if (!row) {
      throw unprocessable('Le responsable doit être un utilisateur actif.', {
        champ: 'responsableId',
      });
    }
  }

  private async costCentersOf(id: string): Promise<DepartmentCostCenterRef[]> {
    const rows = await this.links.find({
      where: { serviceId: id },
      order: { principal: 'DESC', centreCoutId: 'ASC' },
    });
    return rows.map((row) => ({
      centreCoutId: row.centreCoutId,
      principal: row.principal,
    }));
  }

  private async getOrFail(id: string): Promise<Department> {
    const department = await this.departments.findOneBy({ id });
    if (!department) {
      throw notFound('Service introuvable.');
    }
    return department;
  }
}
