export interface PermissionDefinition {
  /** `ressource:action`, the resource being the first segment of the route. */
  code: string;
  libelle: string;
  module: string;
}

interface ResourceDefinition {
  resource: string;
  label: string;
  /** Adds read / create / update / delete / restore. */
  crud: boolean;
  /** Specific actions of section 6 (or the only actions of a non-CRUD resource). */
  actions?: readonly string[];
}

export const CRUD_ACTIONS = [
  'read',
  'create',
  'update',
  'delete',
  'restore',
] as const;

const ACTION_LABELS: Record<string, string> = {
  read: 'consulter',
  create: 'créer',
  update: 'modifier',
  delete: 'supprimer',
  restore: 'restaurer',
  sortie: 'enregistrer une sortie (cession, rebut, perte, vol)',
  'annuler-sortie': 'annuler une sortie',
  soumettre: 'soumettre',
  valider: 'valider',
  rejeter: 'rejeter',
  annuler: 'annuler',
  executer: 'exécuter',
  demarrer: 'démarrer',
  scanner: 'scanner des biens',
  'valider-ecarts': 'valider les écarts',
  'appliquer-ecarts': 'appliquer les écarts',
  cloturer: 'clôturer',
  'forcer-cloture': 'forcer la clôture',
  calculer: 'calculer les dotations',
  verrouiller: 'verrouiller un exercice',
  importer: 'importer',
  exporter: 'exporter',
};

/** Resources of the API, grouped as in section 6. */
export const RESOURCES: readonly ResourceDefinition[] = [
  // Security and administration
  { resource: 'users', label: 'Utilisateurs', crud: true },
  { resource: 'roles', label: 'Rôles', crud: true },
  {
    resource: 'permissions',
    label: 'Permissions',
    crud: false,
    actions: ['read'],
  },
  {
    resource: 'parametres',
    label: 'Paramètres',
    crud: false,
    actions: ['read', 'update'],
  },
  {
    resource: 'audit',
    label: "Journal d'audit",
    crud: false,
    actions: ['read'],
  },
  // Reference data
  { resource: 'sites', label: 'Sites', crud: true },
  { resource: 'localisations', label: 'Localisations', crud: true },
  { resource: 'zones', label: 'Zones', crud: true },
  { resource: 'emplacements', label: 'Emplacements', crud: true },
  { resource: 'services', label: 'Services', crud: true },
  { resource: 'centres-couts', label: 'Centres de coûts', crud: true },
  { resource: 'fournisseurs', label: 'Fournisseurs', crud: true },
  { resource: 'familles-biens', label: 'Familles de biens', crud: true },
  { resource: 'categories-biens', label: 'Catégories de biens', crud: true },
  // Assets and operations
  {
    resource: 'biens',
    label: 'Biens',
    crud: true,
    actions: ['sortie', 'annuler-sortie'],
  },
  { resource: 'codes-barres', label: 'Codes-barres', crud: true },
  { resource: 'documents', label: 'Documents', crud: true },
  {
    resource: 'transferts',
    label: 'Transferts',
    crud: true,
    actions: ['soumettre', 'valider', 'rejeter', 'annuler', 'executer'],
  },
  {
    resource: 'campagnes-inventaire',
    label: "Campagnes d'inventaire",
    crud: true,
    actions: [
      'demarrer',
      'scanner',
      'valider-ecarts',
      'appliquer-ecarts',
      'cloturer',
      'forcer-cloture',
    ],
  },
  {
    resource: 'amortissements',
    label: 'Amortissements',
    crud: false,
    actions: ['read', 'calculer', 'verrouiller'],
  },
  {
    resource: 'import-export',
    label: 'Import / export Excel',
    crud: false,
    actions: ['importer', 'exporter'],
  },
];

export function buildPermissionCatalog(): PermissionDefinition[] {
  return RESOURCES.flatMap(({ resource, label, crud, actions = [] }) =>
    [...(crud ? CRUD_ACTIONS : []), ...actions].map((action) => ({
      code: `${resource}:${action}`,
      libelle: `${label} : ${ACTION_LABELS[action] ?? action}`,
      module: resource,
    })),
  );
}

export const PERMISSION_CATALOG: readonly PermissionDefinition[] =
  buildPermissionCatalog();
