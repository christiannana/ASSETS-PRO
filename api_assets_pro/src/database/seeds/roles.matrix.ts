import { ROLE_CODES } from '../../modules/roles/role-codes';
import { PERMISSION_CATALOG } from './permissions.catalog';

export interface RoleDefinition {
  code: string;
  libelle: string;
  description: string;
  /** Permission codes granted when the role is created by the seed. */
  permissions: readonly string[];
}

const ALL_CODES = PERMISSION_CATALOG.map((permission) => permission.code);

const PATRIMOINE_RESOURCES = [
  'sites',
  'localisations',
  'zones',
  'emplacements',
  'services',
  'centres-couts',
  'fournisseurs',
  'familles-biens',
  'categories-biens',
  'biens',
  'codes-barres',
  'documents',
  'transferts',
  'campagnes-inventaire',
  'amortissements',
  'import-export',
];

const REFERENTIAL_RESOURCES = [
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

const resourceOf = (code: string): string => code.split(':')[0];

const allOf = (resources: readonly string[]): string[] =>
  ALL_CODES.filter((code) => resources.includes(resourceOf(code)));

const readOf = (resources: readonly string[]): string[] =>
  resources.map((resource) => `${resource}:read`);

const ALL_READ = ALL_CODES.filter((code) => code.endsWith(':read'));

export const ROLE_MATRIX: readonly RoleDefinition[] = [
  {
    code: ROLE_CODES.ADMIN,
    libelle: 'Administrateur',
    description:
      "Accès complet à l'application, y compris la sécurité et les paramètres.",
    permissions: ALL_CODES,
  },
  {
    code: ROLE_CODES.GESTIONNAIRE_PATRIMOINE,
    libelle: 'Gestionnaire du patrimoine',
    description:
      'Gère les référentiels, les biens, les transferts, les inventaires, les amortissements et les imports / exports.',
    permissions: [
      ...allOf(PATRIMOINE_RESOURCES).filter(
        (code) => code !== 'biens:annuler-sortie',
      ),
      ...readOf(['users', 'roles', 'permissions', 'parametres', 'audit']),
    ],
  },
  {
    code: ROLE_CODES.RESPONSABLE_SERVICE,
    libelle: 'Responsable de service',
    description:
      'Consulte le patrimoine, initie et valide les transferts de son périmètre, joint des documents et exporte.',
    permissions: [
      ...readOf(
        PATRIMOINE_RESOURCES.filter((resource) => resource !== 'import-export'),
      ),
      'transferts:create',
      'transferts:update',
      'transferts:soumettre',
      'transferts:valider',
      'transferts:rejeter',
      'transferts:annuler',
      'documents:create',
      'import-export:exporter',
    ],
  },
  {
    code: ROLE_CODES.AGENT_INVENTAIRE,
    libelle: "Agent d'inventaire",
    description:
      "Réalise les scans des campagnes d'inventaire auxquelles il est affecté.",
    permissions: [
      ...readOf(REFERENTIAL_RESOURCES),
      'biens:read',
      'codes-barres:read',
      'campagnes-inventaire:read',
      'campagnes-inventaire:scanner',
      'documents:read',
      'documents:create',
    ],
  },
  {
    code: ROLE_CODES.AUDITEUR,
    libelle: 'Auditeur',
    description:
      "Lecture seule sur l'ensemble des données, y compris le journal d'audit ; exports autorisés.",
    permissions: [...ALL_READ, 'import-export:exporter'],
  },
];
