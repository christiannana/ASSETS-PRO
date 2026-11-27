import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../src/database/typeorm.options';
import { PERMISSION_CATALOG } from '../src/database/seeds/permissions.catalog';
import { ROLE_MATRIX } from '../src/database/seeds/roles.matrix';
import { runSeed, SeedError } from '../src/database/seeds/seed';
import { DEFAULT_SETTINGS } from '../src/modules/settings/setting-keys';
import { testDatabaseConfig } from './test-env';
import {
  generatePassword,
  resetSecurityData,
  uniqueEmail,
} from './utils/security-fixtures';

const COUNTED_TABLES = [
  'permissions',
  'roles',
  'roles_permissions',
  'users',
  'users_roles',
  'parametres',
] as const;

describe('Seed (e2e)', () => {
  let dataSource: DataSource;

  async function usersKeptByAudit(): Promise<number> {
    const [{ count }] = await dataSource.query<{ count: number }[]>(
      `SELECT count(*)::int AS count FROM users u
       WHERE EXISTS (
         SELECT 1 FROM journal_audit_biens j WHERE j.user_id = u.id
       )`,
    );
    return count;
  }

  async function counts(): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    for (const table of COUNTED_TABLES) {
      const [{ count }] = await dataSource.query<{ count: number }[]>(
        `SELECT count(*)::int AS count FROM ${table}`,
      );
      result[table] = count;
    }
    return result;
  }

  async function rolePermissionCodes(roleCode: string): Promise<string[]> {
    const rows = await dataSource.query<{ code: string }[]>(
      `SELECT p.code FROM roles_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.id = rp.permission_id
        WHERE r.code = $1
        ORDER BY p.code`,
      [roleCode],
    );
    return rows.map((row) => row.code);
  }

  beforeAll(async () => {
    dataSource = new DataSource(buildDataSourceOptions(testDatabaseConfig()));
    await dataSource.initialize();
  });

  beforeEach(async () => {
    await resetSecurityData(dataSource);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('crée permissions, rôles, matrice, administrateur et paramètres, sans doublon au second passage', async () => {
    const admin = { email: uniqueEmail('admin'), password: generatePassword() };
    const first = await runSeed(dataSource, {
      adminEmail: admin.email,
      adminPassword: admin.password,
    });
    const afterFirst = await counts();
    const links = ROLE_MATRIX.reduce(
      (total, role) => total + role.permissions.length,
      0,
    );
    expect(first).toEqual({
      permissions: {
        creees: PERMISSION_CATALOG.length,
        restaurees: 0,
        misesAJour: 0,
      },
      roles: { crees: 5, restaures: 0 },
      associationsRolePermissionAjoutees: links,
      administrateur: 'cree',
      parametresCrees: DEFAULT_SETTINGS.length,
    });
    expect(afterFirst).toEqual({
      permissions: PERMISSION_CATALOG.length,
      roles: 5,
      roles_permissions: links,
      users: (await usersKeptByAudit()) + 1,
      users_roles: 1,
      parametres: 5,
    });

    const second = await runSeed(dataSource, {
      adminEmail: admin.email,
      adminPassword: admin.password,
    });
    expect(second).toEqual({
      permissions: { creees: 0, restaurees: 0, misesAJour: 0 },
      roles: { crees: 0, restaures: 0 },
      associationsRolePermissionAjoutees: 0,
      administrateur: 'existant',
      parametresCrees: 0,
    });
    expect(await counts()).toEqual(afterFirst);

    const [user] = await dataSource.query<
      { email: string; doit_changer_mdp: boolean; mot_de_passe_hash: string }[]
    >(
      `SELECT email, doit_changer_mdp, mot_de_passe_hash FROM users WHERE email = $1`,
      [admin.email],
    );
    expect(user.email).toBe(admin.email);
    expect(user.doit_changer_mdp).toBe(true);
    expect(user.mot_de_passe_hash).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/,
    );
    expect(user.mot_de_passe_hash).not.toContain(admin.password);

    const settings = await dataSource.query<{ cle: string; valeur: unknown }[]>(
      'SELECT cle, valeur FROM parametres ORDER BY cle',
    );
    expect(Object.fromEntries(settings.map((s) => [s.cle, s.valeur]))).toEqual({
      amortissement_prorata: 'MOIS',
      coefficients_degressifs: expect.any(Object),
      devise_defaut: 'XAF',
      duree_verrouillage_connexion_min: 15,
      taille_max_upload_mo: 20,
    });
  });

  it('est sûr en exécutions concurrentes', async () => {
    const options = {
      adminEmail: uniqueEmail('admin'),
      adminPassword: generatePassword(),
    };
    await Promise.all([
      runSeed(dataSource, options),
      runSeed(dataSource, options),
    ]);
    expect(await counts()).toMatchObject({
      permissions: PERMISSION_CATALOG.length,
      roles: 5,
      users: (await usersKeptByAudit()) + 1,
      users_roles: 1,
      parametres: 5,
    });
  });

  it('refuse de créer l’administrateur sans mot de passe initial conforme', async () => {
    const adminEmail = uniqueEmail('admin');
    await expect(runSeed(dataSource, { adminEmail })).rejects.toThrow(
      SeedError,
    );
    await expect(
      runSeed(dataSource, { adminEmail, adminPassword: 'trop-faible' }),
    ).rejects.toThrow(/politique de mot de passe/);
    await expect(runSeed(dataSource, {})).rejects.toThrow(
      /aucun administrateur actif/,
    );
    expect((await counts()).users).toBe(await usersKeptByAudit());
  });

  it('préserve les modifications faites via l’API et répare les données manquantes', async () => {
    const options = {
      adminEmail: uniqueEmail('admin'),
      adminPassword: generatePassword(),
    };
    await runSeed(dataSource, options);

    await dataSource.query(
      `DELETE FROM roles_permissions rp USING roles r, permissions p
        WHERE rp.role_id = r.id AND rp.permission_id = p.id
          AND r.code = 'AUDITEUR' AND p.code = 'biens:read'`,
    );
    await dataSource.query(
      `UPDATE parametres SET valeur = '"EUR"'::jsonb WHERE cle = 'devise_defaut'`,
    );
    await dataSource.query(
      `UPDATE users SET doit_changer_mdp = false, mot_de_passe_hash = 'conserve'`,
    );
    await dataSource.query(
      `DELETE FROM roles_permissions rp USING permissions p
        WHERE rp.permission_id = p.id AND p.code = 'audit:read'`,
    );
    await dataSource.query(`DELETE FROM permissions WHERE code = 'audit:read'`);

    const report = await runSeed(dataSource, {
      ...options,
      adminPassword: generatePassword(),
    });
    expect(report.permissions.creees).toBe(1);
    expect(report.administrateur).toBe('existant');

    expect(await rolePermissionCodes('AUDITEUR')).not.toContain('biens:read');
    expect(await rolePermissionCodes('AUDITEUR')).toContain('audit:read');
    expect(await rolePermissionCodes('GESTIONNAIRE_PATRIMOINE')).toContain(
      'audit:read',
    );
    expect(await rolePermissionCodes('AGENT_INVENTAIRE')).not.toContain(
      'audit:read',
    );
    expect(await rolePermissionCodes('ADMIN')).toHaveLength(
      PERMISSION_CATALOG.length,
    );

    const [setting] = await dataSource.query<{ valeur: unknown }[]>(
      `SELECT valeur FROM parametres WHERE cle = 'devise_defaut'`,
    );
    expect(setting.valeur).toBe('EUR');
    const [user] = await dataSource.query<
      { doit_changer_mdp: boolean; mot_de_passe_hash: string }[]
    >(
      `SELECT doit_changer_mdp, mot_de_passe_hash FROM users WHERE email = $1`,
      [options.adminEmail],
    );
    expect(user).toEqual({
      doit_changer_mdp: false,
      mot_de_passe_hash: 'conserve',
    });
  });
});
