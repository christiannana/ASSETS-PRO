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
import { PasswordHasherService } from '../auth/password/password-hasher.service';
import { resetAttempts } from '../auth/password/lockout.policy';
import { SessionService } from '../auth/tokens/session.service';
import { ROLE_CODES } from '../roles/role-codes';
import {
  CreateUserDto,
  ReplaceUserRolesDto,
  ReplaceUserSitesDto,
  UpdateUserDto,
  UsersQueryDto,
} from './dto/user.dto';
import { UserRole } from './entities/user-role.entity';
import { UserSite } from './entities/user-site.entity';
import { User } from './entities/user.entity';
import {
  checkAdminManagement,
  checkLastActiveAdmin,
  checkSelfAction,
} from './user-guards';
import { RoleRef, SiteRef, toUserResponse, UserResponse } from './user.mapper';

/** Serialises operations that may remove the last active administrator. */
const ADMIN_ACCOUNTS_LOCK = `SELECT pg_advisory_xact_lock(hashtext('asset-pro:comptes-administrateurs'))`;

const SORTABLE_FIELDS = {
  nom: 'u.nom',
  prenom: 'u.prenom',
  email: 'u.email',
  matricule: 'u.matricule',
  createdAt: 'u.createdAt',
  derniereConnexion: 'u.derniereConnexion',
};

interface UserRoleRow extends RoleRef {
  user_id: string;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly hasher: PasswordHasherService,
    private readonly sessions: SessionService,
    private readonly authorization: AuthorizationService,
  ) {}

  async findAll(query: UsersQueryDto): Promise<Paginated<UserResponse>> {
    const qb = this.users.createQueryBuilder('u');
    if (query.inclureSupprimes) {
      qb.withDeleted();
    }
    if (query.search) {
      const pattern = `%${escapeLikePattern(query.search)}%`;
      qb.andWhere(
        new Brackets((where) => {
          where
            .where('u.nom ILIKE :pattern', { pattern })
            .orWhere('u.prenom ILIKE :pattern', { pattern })
            .orWhere('u.email ILIKE :pattern', { pattern })
            .orWhere('u.matricule ILIKE :pattern', { pattern });
        }),
      );
    }
    if (query.serviceId) {
      qb.andWhere('u.serviceId = :serviceId', { serviceId: query.serviceId });
    }
    if (query.actif !== undefined) {
      qb.andWhere('u.actif = :actif', { actif: query.actif });
    }
    if (query.roleId) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM users_roles ur WHERE ur.user_id = u.id AND ur.role_id = :roleId)',
        { roleId: query.roleId },
      );
    }
    if (query.siteId) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM users_sites us WHERE us.user_id = u.id AND us.site_id = :siteId)',
        { siteId: query.siteId },
      );
    }
    const page = await paginateQuery(qb, query, {
      sortableFields: SORTABLE_FIELDS,
      defaultSort: [
        { column: 'u.nom', direction: 'ASC' },
        { column: 'u.prenom', direction: 'ASC' },
      ],
    });
    const roles = await this.loadRoles(
      this.dataSource.manager,
      page.data.map((user) => user.id),
    );
    const counts = await this.loadInventoryCounts(
      this.dataSource.manager,
      page.data
        .filter((user) =>
          (roles.get(user.id) ?? []).some(
            (role) => role.code === ROLE_CODES.AGENT_INVENTAIRE,
          ),
        )
        .map((user) => user.id),
    );
    return {
      data: page.data.map((user) => {
        const userRoles = roles.get(user.id) ?? [];
        const agent = userRoles.some(
          (role) => role.code === ROLE_CODES.AGENT_INVENTAIRE,
        );
        return toUserResponse(
          user,
          userRoles,
          undefined,
          agent ? (counts.get(user.id) ?? 0) : null,
        );
      }),
      meta: page.meta,
    };
  }

  async findOne(id: string): Promise<UserResponse> {
    const user = await this.getUserOrFail(this.dataSource.manager, id);
    return this.buildResponse(this.dataSource.manager, user);
  }

  async create(
    dto: CreateUserDto,
    actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    const roleIds = dto.roleIds ?? [];
    const siteIds = dto.siteIds ?? [];
    const manager = this.dataSource.manager;
    await this.assertServiceExists(manager, dto.serviceId);
    await assertReferencesExist(
      manager,
      'roles',
      roleIds,
      'roleIds',
      'Un ou plusieurs rôles sont introuvables.',
    );
    await assertReferencesExist(
      manager,
      'sites',
      siteIds,
      'siteIds',
      'Un ou plusieurs sites sont introuvables.',
    );
    const grantsAdmin = await this.includesAdminRole(manager, roleIds);
    assertNoViolation(checkAdminManagement(actor.isAdmin, false, grantsAdmin));

    const motDePasseHash = await this.hasher.hash(dto.motDePasse);
    const id = await this.dataSource.transaction(async (tx) => {
      const result = await tx.insert(User, {
        matricule: dto.matricule ?? null,
        nom: dto.nom,
        prenom: dto.prenom,
        email: dto.email,
        telephone: dto.telephone ?? null,
        serviceId: dto.serviceId ?? null,
        motDePasseHash,
        actif: true,
        doitChangerMdp: true,
        createdBy: actor.userId,
        updatedBy: actor.userId,
      });
      const userId = (result.identifiers[0] as { id: string }).id;
      await this.insertRoles(tx, userId, roleIds);
      await this.insertSites(tx, userId, siteIds);
      return userId;
    });
    return this.findOne(id);
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    const manager = this.dataSource.manager;
    const user = await this.getUserOrFail(manager, id);
    await this.assertCanManage(manager, actor, user.id);
    if (dto.serviceId) {
      await this.assertServiceExists(manager, dto.serviceId);
    }
    await this.users.update(
      { id },
      {
        ...(dto.matricule !== undefined ? { matricule: dto.matricule } : {}),
        ...(dto.nom !== undefined ? { nom: dto.nom } : {}),
        ...(dto.prenom !== undefined ? { prenom: dto.prenom } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.telephone !== undefined ? { telephone: dto.telephone } : {}),
        ...(dto.serviceId !== undefined ? { serviceId: dto.serviceId } : {}),
        updatedBy: actor.userId,
      },
    );
    return this.findOne(id);
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    assertNoViolation(checkSelfAction(actor.userId, id, 'supprimer'));
    await this.dataSource.transaction(async (tx) => {
      await tx.query(ADMIN_ACCOUNTS_LOCK);
      const user = await this.getUserOrFail(tx, id);
      await this.assertCanManage(tx, actor, id);
      await this.assertNotLastActiveAdmin(tx, user);
      await tx.update(
        User,
        { id },
        { deletedAt: new Date(), updatedBy: actor.userId },
      );
      await this.sessions.revokeAllForUser(id, tx);
    });
    this.authorization.invalidateUser(id);
  }

  async restore(id: string, actor: AuthenticatedUser): Promise<UserResponse> {
    const user = await this.users.findOne({ where: { id }, withDeleted: true });
    if (!user) {
      throw this.notFound();
    }
    if (user.deletedAt === null) {
      throw new ConflictException("Cet utilisateur n'est pas supprimé.");
    }
    await this.assertCanManage(this.dataSource.manager, actor, id);
    await this.users.update(
      { id },
      { deletedAt: null, updatedBy: actor.userId },
    );
    this.authorization.invalidateUser(id);
    return this.findOne(id);
  }

  async activate(id: string, actor: AuthenticatedUser): Promise<UserResponse> {
    await this.getUserOrFail(this.dataSource.manager, id);
    await this.assertCanManage(this.dataSource.manager, actor, id);
    await this.users.update({ id }, { actif: true, updatedBy: actor.userId });
    this.authorization.invalidateUser(id);
    return this.findOne(id);
  }

  /** Deactivation also closes every session of the account. */
  async deactivate(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    assertNoViolation(checkSelfAction(actor.userId, id, 'desactiver'));
    await this.dataSource.transaction(async (tx) => {
      await tx.query(ADMIN_ACCOUNTS_LOCK);
      const user = await this.getUserOrFail(tx, id);
      await this.assertCanManage(tx, actor, id);
      await this.assertNotLastActiveAdmin(tx, user);
      await tx.update(User, { id }, { actif: false, updatedBy: actor.userId });
      await this.sessions.revokeAllForUser(id, tx);
    });
    this.authorization.invalidateUser(id);
    return this.findOne(id);
  }

  async unlock(id: string, actor: AuthenticatedUser): Promise<UserResponse> {
    await this.getUserOrFail(this.dataSource.manager, id);
    await this.assertCanManage(this.dataSource.manager, actor, id);
    await this.users.update(
      { id },
      { ...resetAttempts(), updatedBy: actor.userId },
    );
    return this.findOne(id);
  }

  async replaceRoles(
    id: string,
    dto: ReplaceUserRolesDto,
    actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    await this.dataSource.transaction(async (tx) => {
      await tx.query(ADMIN_ACCOUNTS_LOCK);
      const user = await this.getUserOrFail(tx, id);
      await assertReferencesExist(
        tx,
        'roles',
        dto.roleIds,
        'roleIds',
        'Un ou plusieurs rôles sont introuvables.',
      );
      const wasAdmin = await this.hasAdminRole(tx, id);
      const willBeAdmin = await this.includesAdminRole(tx, dto.roleIds);
      assertNoViolation(
        checkAdminManagement(actor.isAdmin, wasAdmin, wasAdmin !== willBeAdmin),
      );
      if (wasAdmin && !willBeAdmin) {
        await this.assertNotLastActiveAdmin(tx, user);
      }
      await tx.delete(UserRole, { userId: id });
      await this.insertRoles(tx, id, dto.roleIds);
      await tx.update(User, { id }, { updatedBy: actor.userId });
    });
    this.authorization.invalidateUser(id);
    return this.findOne(id);
  }

  async replaceSites(
    id: string,
    dto: ReplaceUserSitesDto,
    actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    await this.dataSource.transaction(async (tx) => {
      await this.getUserOrFail(tx, id);
      await this.assertCanManage(tx, actor, id);
      await assertReferencesExist(
        tx,
        'sites',
        dto.siteIds,
        'siteIds',
        'Un ou plusieurs sites sont introuvables.',
      );
      await tx.delete(UserSite, { userId: id });
      await this.insertSites(tx, id, dto.siteIds);
      await tx.update(User, { id }, { updatedBy: actor.userId });
    });
    this.authorization.invalidateUser(id);
    return this.findOne(id);
  }

  private async getUserOrFail(
    manager: EntityManager,
    id: string,
  ): Promise<User> {
    const user = await manager.findOne(User, { where: { id } });
    if (!user) {
      throw this.notFound();
    }
    return user;
  }

  private notFound(): NotFoundException {
    return new NotFoundException('Utilisateur introuvable.');
  }

  private async assertServiceExists(
    manager: EntityManager,
    serviceId: string | null | undefined,
  ): Promise<void> {
    if (serviceId) {
      await assertReferencesExist(
        manager,
        'services',
        [serviceId],
        'serviceId',
        'Le service indiqué est introuvable.',
      );
    }
  }

  private async assertCanManage(
    manager: EntityManager,
    actor: AuthenticatedUser,
    targetId: string,
  ): Promise<void> {
    if (actor.isAdmin) {
      return;
    }
    assertNoViolation(
      checkAdminManagement(false, await this.hasAdminRole(manager, targetId)),
    );
  }

  private async assertNotLastActiveAdmin(
    manager: EntityManager,
    target: User,
  ): Promise<void> {
    const targetIsActiveAdmin =
      target.actif && (await this.hasAdminRole(manager, target.id));
    if (!targetIsActiveAdmin) {
      return;
    }
    const [{ count }] = await manager.query<{ count: number }[]>(
      `SELECT count(DISTINCT u.id)::int AS count
         FROM users u
         JOIN users_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id AND r.deleted_at IS NULL
        WHERE r.code = $1 AND u.actif AND u.deleted_at IS NULL AND u.id <> $2`,
      [ROLE_CODES.ADMIN, target.id],
    );
    assertNoViolation(checkLastActiveAdmin(targetIsActiveAdmin, true, count));
  }

  private async hasAdminRole(
    manager: EntityManager,
    userId: string,
  ): Promise<boolean> {
    const rows = await manager.query<unknown[]>(
      `SELECT 1 FROM users_roles ur
         JOIN roles r ON r.id = ur.role_id AND r.deleted_at IS NULL
        WHERE ur.user_id = $1 AND r.code = $2
        LIMIT 1`,
      [userId, ROLE_CODES.ADMIN],
    );
    return rows.length > 0;
  }

  private async includesAdminRole(
    manager: EntityManager,
    roleIds: readonly string[],
  ): Promise<boolean> {
    if (roleIds.length === 0) {
      return false;
    }
    const rows = await manager.query<unknown[]>(
      `SELECT 1 FROM roles WHERE id = ANY($1::uuid[]) AND code = $2 AND deleted_at IS NULL LIMIT 1`,
      [roleIds, ROLE_CODES.ADMIN],
    );
    return rows.length > 0;
  }

  private async insertRoles(
    manager: EntityManager,
    userId: string,
    roleIds: readonly string[],
  ): Promise<void> {
    if (roleIds.length > 0) {
      await manager.insert(
        UserRole,
        roleIds.map((roleId) => ({ userId, roleId })),
      );
    }
  }

  private async insertSites(
    manager: EntityManager,
    userId: string,
    siteIds: readonly string[],
  ): Promise<void> {
    if (siteIds.length > 0) {
      await manager.insert(
        UserSite,
        siteIds.map((siteId) => ({ userId, siteId })),
      );
    }
  }

  private async loadRoles(
    manager: EntityManager,
    userIds: readonly string[],
  ): Promise<Map<string, RoleRef[]>> {
    const byUser = new Map<string, RoleRef[]>();
    if (userIds.length === 0) {
      return byUser;
    }
    const rows = await manager.query<UserRoleRow[]>(
      `SELECT ur.user_id, r.id, r.code, r.libelle
         FROM users_roles ur
         JOIN roles r ON r.id = ur.role_id AND r.deleted_at IS NULL
        WHERE ur.user_id = ANY($1::uuid[])
        ORDER BY r.code`,
      [userIds],
    );
    for (const { user_id: userId, id, code, libelle } of rows) {
      byUser.set(userId, [
        ...(byUser.get(userId) ?? []),
        { id, code, libelle },
      ]);
    }
    return byUser;
  }

  private async buildResponse(
    manager: EntityManager,
    user: User,
  ): Promise<UserResponse> {
    const roles = await this.loadRoles(manager, [user.id]);
    const sites = await manager.query<SiteRef[]>(
      `SELECT s.id, s.code, s.nom
         FROM users_sites us
         JOIN sites s ON s.id = us.site_id AND s.deleted_at IS NULL
        WHERE us.user_id = $1
        ORDER BY s.code`,
      [user.id],
    );
    const userRoles = roles.get(user.id) ?? [];
    return toUserResponse(
      user,
      userRoles,
      sites,
      userRoles.some((role) => role.code === ROLE_CODES.AGENT_INVENTAIRE)
        ? ((await this.loadInventoryCounts(manager, [user.id])).get(user.id) ??
          0)
        : null,
    );
  }

  /** Distinct assets each inventory agent has recorded. */
  private async loadInventoryCounts(
    manager: EntityManager,
    userIds: readonly string[],
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (userIds.length === 0) {
      return counts;
    }
    const rows = await manager.query<{ id: string; n: number }[]>(
      `SELECT utilisateur_id AS id, COUNT(DISTINCT bien_id)::int AS n
         FROM inventaires
        WHERE utilisateur_id = ANY($1::uuid[])
        GROUP BY utilisateur_id`,
      [userIds],
    );
    for (const row of rows) {
      counts.set(row.id, row.n);
    }
    return counts;
  }
}
