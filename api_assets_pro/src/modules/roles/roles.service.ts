import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, Repository } from 'typeorm';
import { assertNoViolation } from '../../common/errors/guard-violation';
import {
  Paginated,
  paginateQuery,
} from '../../common/pagination/pagination.util';
import { assertReferencesExist } from '../../database/reference-check';
import { escapeLikePattern } from '../../database/sql.util';
import { AuthorizationService } from '../auth/authorization/authorization.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  CreateRoleDto,
  ReplaceRolePermissionsDto,
  RolesQueryDto,
  UpdateRoleDto,
} from './dto/role.dto';
import { Permission } from './entities/permission.entity';
import { RolePermission } from './entities/role-permission.entity';
import { Role } from './entities/role.entity';
import { checkRoleDeletion, checkRolePermissionsEditable } from './role-guards';
import {
  PermissionResponse,
  RoleResponse,
  toPermissionResponse,
  toRoleResponse,
} from './role.mapper';

@Injectable()
export class RolesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Permission)
    private readonly permissions: Repository<Permission>,
    private readonly authorization: AuthorizationService,
  ) {}

  findAll(query: RolesQueryDto): Promise<Paginated<RoleResponse>> {
    const qb = this.roles.createQueryBuilder('r');
    if (query.inclureSupprimes) {
      qb.withDeleted();
    }
    if (query.search) {
      const pattern = `%${escapeLikePattern(query.search)}%`;
      qb.andWhere(
        new Brackets((where) => {
          where
            .where('r.code ILIKE :pattern', { pattern })
            .orWhere('r.libelle ILIKE :pattern', { pattern });
        }),
      );
    }
    return paginateQuery(
      qb,
      query,
      {
        sortableFields: {
          code: 'r.code',
          libelle: 'r.libelle',
          createdAt: 'r.createdAt',
        },
        defaultSort: [{ column: 'r.code', direction: 'ASC' }],
      },
      (role) => toRoleResponse(role),
    );
  }

  async findOne(id: string): Promise<RoleResponse> {
    const role = await this.getRoleOrFail(this.dataSource.manager, id);
    const permissions = await this.permissions
      .createQueryBuilder('p')
      .innerJoin(RolePermission, 'rp', 'rp.permissionId = p.id')
      .where('rp.roleId = :roleId', { roleId: id })
      .orderBy('p.module', 'ASC')
      .addOrderBy('p.code', 'ASC')
      .getMany();
    return toRoleResponse(role, permissions.map(toPermissionResponse));
  }

  async create(
    dto: CreateRoleDto,
    actor: AuthenticatedUser,
  ): Promise<RoleResponse> {
    const result = await this.roles.insert({
      code: dto.code,
      libelle: dto.libelle,
      description: dto.description ?? null,
      systeme: false,
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });
    return this.findOne((result.identifiers[0] as { id: string }).id);
  }

  async update(
    id: string,
    dto: UpdateRoleDto,
    actor: AuthenticatedUser,
  ): Promise<RoleResponse> {
    await this.getRoleOrFail(this.dataSource.manager, id);
    await this.roles.update(
      { id },
      {
        ...(dto.libelle !== undefined ? { libelle: dto.libelle } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        updatedBy: actor.userId,
      },
    );
    this.authorization.invalidateAll();
    return this.findOne(id);
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.dataSource.transaction(async (tx) => {
      const role = await this.getRoleOrFail(tx, id, true);
      const [{ count }] = await tx.query<{ count: number }[]>(
        `SELECT count(*)::int AS count
           FROM users_roles ur
           JOIN users u ON u.id = ur.user_id AND u.deleted_at IS NULL
          WHERE ur.role_id = $1`,
        [id],
      );
      assertNoViolation(checkRoleDeletion(role, count));
      await tx.update(
        Role,
        { id },
        { deletedAt: new Date(), updatedBy: actor.userId },
      );
    });
    this.authorization.invalidateAll();
  }

  async restore(id: string, actor: AuthenticatedUser): Promise<RoleResponse> {
    const role = await this.roles.findOne({ where: { id }, withDeleted: true });
    if (!role) {
      throw this.notFound();
    }
    if (role.deletedAt === null) {
      throw new ConflictException("Ce rôle n'est pas supprimé.");
    }
    await this.roles.update(
      { id },
      { deletedAt: null, updatedBy: actor.userId },
    );
    this.authorization.invalidateAll();
    return this.findOne(id);
  }

  async replacePermissions(
    id: string,
    dto: ReplaceRolePermissionsDto,
    actor: AuthenticatedUser,
  ): Promise<RoleResponse> {
    await this.dataSource.transaction(async (tx) => {
      const role = await this.getRoleOrFail(tx, id, true);
      assertNoViolation(checkRolePermissionsEditable(role));
      await assertReferencesExist(
        tx,
        'permissions',
        dto.permissionIds,
        'permissionIds',
        'Une ou plusieurs permissions sont introuvables.',
      );
      await tx.delete(RolePermission, { roleId: id });
      if (dto.permissionIds.length > 0) {
        await tx.insert(
          RolePermission,
          dto.permissionIds.map((permissionId) => ({
            roleId: id,
            permissionId,
          })),
        );
      }
      await tx.update(Role, { id }, { updatedBy: actor.userId });
    });
    this.authorization.invalidateAll();
    return this.findOne(id);
  }

  async listPermissions(): Promise<PermissionResponse[]> {
    const permissions = await this.permissions.find({
      order: { module: 'ASC', code: 'ASC' },
    });
    return permissions.map(toPermissionResponse);
  }

  private async getRoleOrFail(
    manager: EntityManager,
    id: string,
    lockForUpdate = false,
  ): Promise<Role> {
    const role = await manager.findOne(Role, {
      where: { id },
      ...(lockForUpdate
        ? { lock: { mode: 'pessimistic_write' as const } }
        : {}),
    });
    if (!role) {
      throw this.notFound();
    }
    return role;
  }

  private notFound(): NotFoundException {
    return new NotFoundException('Rôle introuvable.');
  }
}
