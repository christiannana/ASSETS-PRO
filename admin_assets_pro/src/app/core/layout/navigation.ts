export interface NavItem {
  label: string;
  icon: string;
  route: string;
  /** Au moins une de ces permissions suffit pour voir l'item. */
  permissions: string[];
  /** Faux tant que la phase qui livre l'écran n'est pas terminée : l'item n'apparaît pas. */
  delivered: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Carte de navigation (plan, section 1.1). */
export const NAVIGATION: NavGroup[] = [
  {
    label: '',
    items: [
      {
        label: 'Tableau de bord',
        icon: 'space_dashboard',
        route: '/',
        permissions: ['biens:read'],
        delivered: true,
      },
    ],
  },
  {
    label: 'Patrimoine',
    items: [
      {
        label: 'Biens',
        icon: 'inventory_2',
        route: '/biens',
        permissions: ['biens:read'],
        delivered: true,
      },
      {
        label: 'Import / export',
        icon: 'upload_file',
        route: '/imports',
        permissions: ['import-export:importer', 'import-export:exporter'],
        delivered: true,
      },
    ],
  },
  {
    label: 'Mouvements',
    items: [
      {
        label: 'Transferts',
        icon: 'swap_horiz',
        route: '/transferts',
        permissions: ['transferts:read'],
        delivered: true,
      },
      {
        label: 'Inventaires',
        icon: 'fact_check',
        route: '/inventaires',
        permissions: ['campagnes-inventaire:read'],
        delivered: true,
      },
    ],
  },
  {
    label: 'Valeur',
    items: [
      {
        label: 'Amortissements',
        icon: 'account_balance',
        route: '/amortissements',
        permissions: ['amortissements:read'],
        delivered: true,
      },
    ],
  },
  {
    label: 'Référentiels',
    items: [
      {
        label: 'Sites',
        icon: 'location_city',
        route: '/referentiels/sites',
        permissions: ['sites:read'],
        delivered: true,
      },
      {
        label: 'Localisations',
        icon: 'apartment',
        route: '/referentiels/localisations',
        permissions: ['localisations:read'],
        delivered: true,
      },
      {
        label: 'Zones',
        icon: 'grid_view',
        route: '/referentiels/zones',
        permissions: ['zones:read'],
        delivered: true,
      },
      {
        label: 'Emplacements',
        icon: 'meeting_room',
        route: '/referentiels/emplacements',
        permissions: ['emplacements:read'],
        delivered: true,
      },
      {
        label: 'Services',
        icon: 'corporate_fare',
        route: '/referentiels/services',
        permissions: ['services:read'],
        delivered: true,
      },
      {
        label: 'Centres de coûts',
        icon: 'payments',
        route: '/referentiels/centres-couts',
        permissions: ['centres-couts:read'],
        delivered: true,
      },
      {
        label: 'Fournisseurs',
        icon: 'local_shipping',
        route: '/referentiels/fournisseurs',
        permissions: ['fournisseurs:read'],
        delivered: true,
      },
      {
        label: 'Familles',
        icon: 'category',
        route: '/referentiels/familles',
        permissions: ['familles-biens:read'],
        delivered: true,
      },
      {
        label: 'Catégories',
        icon: 'sell',
        route: '/referentiels/categories',
        permissions: ['categories-biens:read'],
        delivered: true,
      },
    ],
  },
  {
    label: 'Administration',
    items: [
      {
        label: 'Utilisateurs',
        icon: 'group',
        route: '/admin/utilisateurs',
        permissions: ['users:read'],
        delivered: true,
      },
      {
        label: 'Rôles',
        icon: 'badge',
        route: '/admin/roles',
        permissions: ['roles:read'],
        delivered: true,
      },
      {
        label: 'Paramètres',
        icon: 'settings',
        route: '/admin/parametres',
        permissions: ['parametres:read'],
        delivered: true,
      },
      {
        label: 'Journal',
        icon: 'history',
        route: '/admin/audit',
        permissions: ['audit:read'],
        delivered: true,
      },
    ],
  },
];

/**
 * Garde uniquement les items autorisés (au moins une permission) et livrés.
 * Les groupes qui se retrouvent vides disparaissent.
 */
export function visibleNavigation(
  groups: readonly NavGroup[],
  has: (permission: string) => boolean,
  options: { onlyDelivered: boolean } = { onlyDelivered: true },
): NavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          (!options.onlyDelivered || item.delivered) &&
          item.permissions.some((permission) => has(permission)),
      ),
    }))
    .filter((group) => group.items.length > 0);
}
