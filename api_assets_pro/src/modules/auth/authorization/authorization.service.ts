import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { hasAdminRole, resolvePermissions } from './permission-resolver';

export interface RoleSummary {
  id: string;
  code: string;
  libelle: string;
}

/** Everything the guards need to know about a user, rebuilt at most once a minute. */
export interface AuthorizationContext {
  userId: string;
  actif: boolean;
  doitChangerMdp: boolean;
  isAdmin: boolean;
  roles: readonly RoleSummary[];
  permissions: ReadonlySet<string>;
  siteIds: readonly string[];
}

interface CacheEntry {
  context: AuthorizationContext | null;
  expiresAt: number;
}

interface UserStatusRow {
  actif: boolean;
  doit_changer_mdp: boolean;
}

interface RolePermissionRow {
  role_id: string;
  role_code: string;
  role_libelle: string;
  permission_code: string | null;
}

/**
 * Loads users' roles, permissions and sites from the database, with a 60 s in-memory
 * cache. Every change to roles, permissions or assignments must call `invalidateUser`
 * or `invalidateAll`.
 */
@Injectable()
export class AuthorizationService {
  static readonly CACHE_TTL_MS = 60_000;
  private static readonly MAX_CACHE_ENTRIES = 10_000;

  private readonly cache = new Map<string, CacheEntry>();

  constructor(private readonly dataSource: DataSource) {}

  /** Context of an existing, non-deleted user; null otherwise. */
  async getContext(userId: string): Promise<AuthorizationContext | null> {
    const cached = this.cache.get(userId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.context;
    }
    const context = await this.load(userId);
    if (this.cache.size >= AuthorizationService.MAX_CACHE_ENTRIES) {
      this.cache.clear();
    }
    this.cache.set(userId, {
      context,
      expiresAt: Date.now() + AuthorizationService.CACHE_TTL_MS,
    });
    return context;
  }

  invalidateUser(userId: string): void {
    this.cache.delete(userId);
  }

  invalidateAll(): void {
    this.cache.clear();
  }

  private async load(userId: string): Promise<AuthorizationContext | null> {
    const users = await this.dataSource.query<UserStatusRow[]>(
      `SELECT actif, doit_changer_mdp FROM users WHERE id = $1 AND deleted_at IS NULL`,
      [userId],
    );
    if (users.length === 0) {
      return null;
    }

    const rows = await this.dataSource.query<RolePermissionRow[]>(
      `SELECT r.id AS role_id, r.code AS role_code, r.libelle AS role_libelle, p.code AS permission_code
         FROM users_roles ur
         JOIN roles r ON r.id = ur.role_id AND r.deleted_at IS NULL
         LEFT JOIN roles_permissions rp ON rp.role_id = r.id
         LEFT JOIN permissions p ON p.id = rp.permission_id AND p.deleted_at IS NULL
        WHERE ur.user_id = $1`,
      [userId],
    );
    const rolesById = new Map<
      string,
      RoleSummary & { permissions: string[] }
    >();
    for (const row of rows) {
      const role = rolesById.get(row.role_id) ?? {
        id: row.role_id,
        code: row.role_code,
        libelle: row.role_libelle,
        permissions: [],
      };
      if (row.permission_code) {
        role.permissions.push(row.permission_code);
      }
      rolesById.set(row.role_id, role);
    }
    const roles = [...rolesById.values()].sort((a, b) =>
      a.code.localeCompare(b.code),
    );

    const isAdmin = hasAdminRole(roles);
    const allPermissionCodes = isAdmin
      ? (
          await this.dataSource.query<{ code: string }[]>(
            `SELECT code FROM permissions WHERE deleted_at IS NULL`,
          )
        ).map((row) => row.code)
      : [];

    const sites = await this.dataSource.query<{ id: string }[]>(
      `SELECT s.id FROM users_sites us
         JOIN sites s ON s.id = us.site_id AND s.deleted_at IS NULL
        WHERE us.user_id = $1`,
      [userId],
    );

    return {
      userId,
      actif: users[0].actif,
      doitChangerMdp: users[0].doit_changer_mdp,
      isAdmin,
      roles: roles.map(({ id, code, libelle }) => ({ id, code, libelle })),
      permissions: resolvePermissions(roles, allPermissionCodes),
      siteIds: sites.map((site) => site.id),
    };
  }
}
