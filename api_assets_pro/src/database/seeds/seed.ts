import { DataSource, EntityManager } from 'typeorm';
import { PasswordHasherService } from '../../modules/auth/password/password-hasher.service';
import { checkPasswordPolicy } from '../../modules/auth/password/password-policy';
import { Permission } from '../../modules/roles/entities/permission.entity';
import { Role } from '../../modules/roles/entities/role.entity';
import { ROLE_CODES } from '../../modules/roles/role-codes';
import { Setting } from '../../modules/settings/entities/setting.entity';
import { DEFAULT_SETTINGS } from '../../modules/settings/setting-keys';
import { User } from '../../modules/users/entities/user.entity';
import { PERMISSION_CATALOG } from './permissions.catalog';
import { ROLE_MATRIX } from './roles.matrix';

export interface SeedOptions {
  adminEmail?: string;
  adminPassword?: string;
}

export interface SeedReport {
  permissions: { creees: number; restaurees: number; misesAJour: number };
  roles: { crees: number; restaures: number };
  associationsRolePermissionAjoutees: number;
  administrateur: 'cree' | 'existant';
  parametresCrees: number;
}

export class SeedError extends Error {}

const SEED_LOCK = `SELECT pg_advisory_xact_lock(hashtext('asset-pro:seed'))`;
const ADMIN_LAST_NAME = 'Administrateur';
const ADMIN_FIRST_NAME = 'ASSET PRO';

/**
 * Idempotent initial data: permissions, roles with their matrix, initial administrator and
 * default settings. Replaying it never duplicates rows nor overrides changes made through
 * the API (role permissions edited by an administrator, setting values, admin password).
 */
export async function runSeed(
  dataSource: DataSource,
  options: SeedOptions,
): Promise<SeedReport> {
  const hasher = new PasswordHasherService();
  const adminPasswordHash = await prepareAdminPasswordHash(
    dataSource.manager,
    options,
    hasher,
  );
  return dataSource.transaction(async (manager) => {
    await manager.query(SEED_LOCK);
    const permissions = await seedPermissions(manager);
    const roles = await seedRoles(
      manager,
      permissions.idsByCode,
      permissions.createdCodes,
    );
    const administrateur = await seedAdmin(
      manager,
      options,
      adminPasswordHash,
      roles.adminRoleId,
    );
    const parametresCrees = await seedSettings(manager);
    return {
      permissions: permissions.report,
      roles: roles.report,
      associationsRolePermissionAjoutees: roles.linksAdded,
      administrateur,
      parametresCrees,
    };
  });
}

/** Hashes the initial admin password only when the admin account has to be created. */
async function prepareAdminPasswordHash(
  manager: EntityManager,
  options: SeedOptions,
  hasher: PasswordHasherService,
): Promise<string | null> {
  if (!options.adminEmail) {
    return null;
  }
  if (await findUserIdByEmail(manager, options.adminEmail)) {
    return null;
  }
  if (!options.adminPassword) {
    throw new SeedError(
      `ADMIN_INITIAL_PASSWORD est requis pour créer le compte administrateur initial (${options.adminEmail}).`,
    );
  }
  const missing = checkPasswordPolicy(options.adminPassword);
  if (missing.length > 0) {
    throw new SeedError(
      `ADMIN_INITIAL_PASSWORD ne respecte pas la politique de mot de passe (il faut ${missing.join(', ')}).`,
    );
  }
  return hasher.hash(options.adminPassword);
}

async function seedPermissions(manager: EntityManager): Promise<{
  idsByCode: Map<string, string>;
  createdCodes: Set<string>;
  report: SeedReport['permissions'];
}> {
  const existing = await manager.find(Permission, { withDeleted: true });
  const byCode = new Map(existing.map((p) => [p.code.toLowerCase(), p]));
  const idsByCode = new Map<string, string>();
  const createdCodes = new Set<string>();
  const report = { creees: 0, restaurees: 0, misesAJour: 0 };

  for (const definition of PERMISSION_CATALOG) {
    const current = byCode.get(definition.code);
    if (!current) {
      const result = await manager.insert(Permission, definition);
      idsByCode.set(
        definition.code,
        (result.identifiers[0] as { id: string }).id,
      );
      createdCodes.add(definition.code);
      report.creees += 1;
      continue;
    }
    idsByCode.set(definition.code, current.id);
    if (current.deletedAt !== null) {
      await manager.update(Permission, { id: current.id }, { deletedAt: null });
      report.restaurees += 1;
    }
    if (
      current.libelle !== definition.libelle ||
      current.module !== definition.module
    ) {
      await manager.update(
        Permission,
        { id: current.id },
        { libelle: definition.libelle, module: definition.module },
      );
      report.misesAJour += 1;
    }
  }
  return { idsByCode, createdCodes, report };
}

async function seedRoles(
  manager: EntityManager,
  permissionIds: Map<string, string>,
  createdPermissionCodes: Set<string>,
): Promise<{
  adminRoleId: string;
  linksAdded: number;
  report: SeedReport['roles'];
}> {
  const existing = await manager.find(Role, { withDeleted: true });
  const byCode = new Map(existing.map((r) => [r.code.toUpperCase(), r]));
  const report = { crees: 0, restaures: 0 };
  let linksAdded = 0;
  let adminRoleId = '';

  for (const definition of ROLE_MATRIX) {
    const current = byCode.get(definition.code);
    let roleId: string;
    let granted: readonly string[];
    if (!current) {
      const result = await manager.insert(Role, {
        code: definition.code,
        libelle: definition.libelle,
        description: definition.description,
        systeme: true,
      });
      roleId = (result.identifiers[0] as { id: string }).id;
      granted = definition.permissions;
      report.crees += 1;
    } else {
      roleId = current.id;
      if (current.deletedAt !== null || !current.systeme) {
        await manager.update(
          Role,
          { id: roleId },
          { deletedAt: null, systeme: true },
        );
        report.restaures += current.deletedAt !== null ? 1 : 0;
      }
      // Existing roles keep the permissions chosen by administrators; only permissions
      // created by this run are granted according to the matrix. ADMIN always gets all.
      granted =
        definition.code === ROLE_CODES.ADMIN
          ? definition.permissions
          : definition.permissions.filter((code) =>
              createdPermissionCodes.has(code),
            );
    }
    if (definition.code === ROLE_CODES.ADMIN) {
      adminRoleId = roleId;
    }
    linksAdded += await grantPermissions(
      manager,
      roleId,
      granted.map((code) => permissionIds.get(code) as string),
    );
  }
  return { adminRoleId, linksAdded, report };
}

async function grantPermissions(
  manager: EntityManager,
  roleId: string,
  permissionIds: readonly string[],
): Promise<number> {
  if (permissionIds.length === 0) {
    return 0;
  }
  const rows = await manager.query<unknown[]>(
    `INSERT INTO roles_permissions (role_id, permission_id)
     SELECT $1, unnest($2::uuid[])
     ON CONFLICT DO NOTHING
     RETURNING permission_id`,
    [roleId, permissionIds],
  );
  return rows.length;
}

async function seedAdmin(
  manager: EntityManager,
  options: SeedOptions,
  passwordHash: string | null,
  adminRoleId: string,
): Promise<SeedReport['administrateur']> {
  if (!options.adminEmail) {
    const [{ count }] = await manager.query<{ count: number }[]>(
      `SELECT count(*)::int AS count
         FROM users u
         JOIN users_roles ur ON ur.user_id = u.id
        WHERE ur.role_id = $1 AND u.actif AND u.deleted_at IS NULL`,
      [adminRoleId],
    );
    if (count === 0) {
      throw new SeedError(
        "ADMIN_EMAIL et ADMIN_INITIAL_PASSWORD sont requis : aucun administrateur actif n'existe.",
      );
    }
    return 'existant';
  }
  if (!passwordHash || (await findUserIdByEmail(manager, options.adminEmail))) {
    return 'existant';
  }
  const result = await manager.insert(User, {
    nom: ADMIN_LAST_NAME,
    prenom: ADMIN_FIRST_NAME,
    email: options.adminEmail.trim().toLowerCase(),
    motDePasseHash: passwordHash,
    actif: true,
    doitChangerMdp: true,
  });
  const userId = (result.identifiers[0] as { id: string }).id;
  await manager.query(
    `INSERT INTO users_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [userId, adminRoleId],
  );
  return 'cree';
}

async function seedSettings(manager: EntityManager): Promise<number> {
  const existing = await manager.find(Setting, {
    withDeleted: true,
    select: { id: true, cle: true },
  });
  const keys = new Set(existing.map((setting) => setting.cle.toLowerCase()));
  let created = 0;
  for (const setting of DEFAULT_SETTINGS) {
    if (!keys.has(setting.cle)) {
      await manager.save(Setting, { ...setting, modifiable: true });
      created += 1;
    }
  }
  return created;
}

async function findUserIdByEmail(
  manager: EntityManager,
  email: string,
): Promise<string | null> {
  const rows = await manager.query<{ id: string }[]>(
    `SELECT id FROM users WHERE lower(email) = lower($1) AND deleted_at IS NULL`,
    [email.trim()],
  );
  return rows[0]?.id ?? null;
}
