import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROLE_CODES } from '../../modules/roles/role-codes';
import { DEFAULT_SETTINGS } from '../../modules/settings/setting-keys';
import { CRUD_ACTIONS, PERMISSION_CATALOG } from './permissions.catalog';
import {
  renderRolesPermissionsDoc,
  ROLES_PERMISSIONS_DOC_PATH,
} from './roles-permissions.doc';
import { ROLE_MATRIX } from './roles.matrix';

const codes = PERMISSION_CATALOG.map((permission) => permission.code);
const role = (code: string) =>
  ROLE_MATRIX.find((definition) => definition.code === code)!;

describe('permission catalog', () => {
  it('has unique codes matching the database format', () => {
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) {
      expect(code).toMatch(/^[a-z0-9-]+:[a-z0-9-]+$/);
    }
  });

  it('gives the five CRUD actions to every CRUD resource', () => {
    for (const resource of ['users', 'roles', 'sites', 'biens', 'transferts']) {
      for (const action of CRUD_ACTIONS) {
        expect(codes).toContain(`${resource}:${action}`);
      }
    }
  });

  it('contains the specific actions of section 6', () => {
    expect(codes).toEqual(
      expect.arrayContaining([
        'biens:sortie',
        'transferts:soumettre',
        'transferts:valider',
        'transferts:rejeter',
        'transferts:annuler',
        'transferts:executer',
        'campagnes-inventaire:demarrer',
        'campagnes-inventaire:cloturer',
        'campagnes-inventaire:forcer-cloture',
        'campagnes-inventaire:appliquer-ecarts',
        'campagnes-inventaire:scanner',
        'amortissements:calculer',
        'amortissements:verrouiller',
        'import-export:importer',
        'import-export:exporter',
        'audit:read',
        'parametres:read',
        'parametres:update',
        'permissions:read',
      ]),
    );
  });
});

describe('role matrix', () => {
  it('defines the five initial roles', () => {
    expect(ROLE_MATRIX.map((definition) => definition.code)).toEqual(
      Object.values(ROLE_CODES),
    );
  });

  it('only references permissions of the catalog, without duplicates', () => {
    for (const definition of ROLE_MATRIX) {
      expect(new Set(definition.permissions).size).toBe(
        definition.permissions.length,
      );
      for (const code of definition.permissions) {
        expect(codes).toContain(code);
      }
    }
  });

  it('grants everything to ADMIN', () => {
    expect([...role(ROLE_CODES.ADMIN).permissions].sort()).toEqual(
      [...codes].sort(),
    );
  });

  it('keeps AUDITEUR read-only (reads and exports)', () => {
    for (const code of role(ROLE_CODES.AUDITEUR).permissions) {
      expect(code.endsWith(':read') || code === 'import-export:exporter').toBe(
        true,
      );
    }
    expect(role(ROLE_CODES.AUDITEUR).permissions).toContain('audit:read');
  });

  it('lets an inventory agent scan but not administer', () => {
    const agent = role(ROLE_CODES.AGENT_INVENTAIRE).permissions;
    expect(agent).toContain('campagnes-inventaire:scanner');
    expect(agent.some((code) => code.startsWith('users:'))).toBe(false);
    expect(agent).not.toContain('campagnes-inventaire:cloturer');
  });

  it('gives referential management to the asset manager and read-only access to the other roles', () => {
    const referentials = [
      'sites',
      'localisations',
      'zones',
      'emplacements',
      'services',
      'centres-couts',
      'fournisseurs',
      'familles-biens',
      'categories-biens',
    ];
    const writes = ['create', 'update', 'delete', 'restore'];
    const manager = role(ROLE_CODES.GESTIONNAIRE_PATRIMOINE).permissions;
    const readers = [
      ROLE_CODES.RESPONSABLE_SERVICE,
      ROLE_CODES.AGENT_INVENTAIRE,
      ROLE_CODES.AUDITEUR,
    ];
    for (const resource of referentials) {
      expect(manager).toContain(`${resource}:read`);
      for (const action of writes) {
        expect(manager).toContain(`${resource}:${action}`);
      }
      for (const code of readers) {
        const permissions = role(code).permissions;
        expect(permissions).toContain(`${resource}:read`);
        for (const action of writes) {
          expect(permissions).not.toContain(`${resource}:${action}`);
        }
      }
    }
    expect(manager).not.toContain('parametres:update');
    expect(role(ROLE_CODES.ADMIN).permissions).toContain('parametres:update');
    for (const code of readers) {
      expect(role(code).permissions).not.toContain('parametres:update');
    }
  });

  it('keeps security administration out of the asset manager role', () => {
    const manager = role(ROLE_CODES.GESTIONNAIRE_PATRIMOINE).permissions;
    expect(manager).toContain('biens:sortie');
    expect(manager).not.toContain('users:create');
    expect(manager).not.toContain('roles:update');
    expect(manager).not.toContain('parametres:update');
    expect(manager).not.toContain('biens:annuler-sortie');
    expect(role(ROLE_CODES.ADMIN).permissions).toContain(
      'biens:annuler-sortie',
    );
  });
});

describe('default settings', () => {
  it('match the values required by the specification', () => {
    const values = Object.fromEntries(
      DEFAULT_SETTINGS.map((setting) => [setting.cle, setting.valeur]),
    );
    expect(values).toEqual({
      devise_defaut: 'XAF',
      amortissement_prorata: 'MOIS',
      coefficients_degressifs: { '3-4': 1.25, '5-6': 1.75, '7+': 2.25 },
      taille_max_upload_mo: 20,
      duree_verrouillage_connexion_min: 15,
    });
  });
});

describe('docs/ROLES_PERMISSIONS.md', () => {
  it('is up to date with the catalog and the matrix (npm run docs:roles)', () => {
    const file = readFileSync(
      join(__dirname, '..', '..', '..', ROLES_PERMISSIONS_DOC_PATH),
      'utf8',
    ).replace(/\r\n/g, '\n');
    expect(file).toBe(renderRolesPermissionsDoc());
  });
});
