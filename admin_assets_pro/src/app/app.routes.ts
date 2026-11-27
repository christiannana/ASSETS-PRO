import { Route, Routes } from '@angular/router';
import { anyPermissionGuard, authGuard, passwordGuard, permissionGuard } from './core/auth/guards';
import { homeGuard } from './core/layout/home-guard';

/** Une page de référentiel : titre, fil d'Ariane et permission de lecture. */
function referential(
  path: string,
  title: string,
  permission: string,
  loadComponent: Route['loadComponent'],
): Route {
  return {
    path,
    canActivate: [permissionGuard(permission)],
    loadComponent,
    title,
    data: { breadcrumb: title },
  };
}

export const routes: Routes = [
  {
    path: 'connexion',
    loadComponent: () => import('./features/auth/login-page').then((module) => module.LoginPage),
    title: 'Connexion',
  },
  {
    path: 'mot-de-passe-oublie',
    loadComponent: () =>
      import('./features/auth/forgot-password-page').then((module) => module.ForgotPasswordPage),
    title: 'Mot de passe oublié',
  },
  {
    path: 'reinitialiser-mot-de-passe',
    loadComponent: () =>
      import('./features/auth/reset-password-page').then((module) => module.ResetPasswordPage),
    title: 'Réinitialisation',
  },
  {
    path: 'compte/mot-de-passe',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/auth/change-password-page').then((module) => module.ChangePasswordPage),
    title: 'Mot de passe',
  },
  {
    path: '',
    canActivate: [authGuard, passwordGuard],
    loadComponent: () => import('./core/layout/shell').then((module) => module.Shell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        canActivate: [homeGuard],
        loadComponent: () =>
          import('./features/dashboard/dashboard-page').then((module) => module.DashboardPage),
        title: 'Tableau de bord',
        data: { breadcrumb: 'Tableau de bord' },
      },
      {
        path: 'biens',
        data: { breadcrumb: 'Biens' },
        children: [
          {
            path: '',
            pathMatch: 'full',
            canActivate: [permissionGuard('biens:read')],
            loadComponent: () =>
              import('./features/biens/assets-list-page').then((module) => module.AssetsListPage),
            title: 'Biens',
          },
          {
            path: 'nouveau',
            canActivate: [permissionGuard('biens:read', 'biens:create')],
            loadComponent: () =>
              import('./features/biens/asset-form-page').then((module) => module.AssetFormPage),
            title: 'Nouveau bien',
            data: { breadcrumb: 'Nouveau bien' },
          },
          {
            path: ':id',
            data: { breadcrumb: 'Fiche du bien' },
            children: [
              {
                path: '',
                pathMatch: 'full',
                canActivate: [permissionGuard('biens:read')],
                loadComponent: () =>
                  import('./features/biens/asset-detail-page').then(
                    (module) => module.AssetDetailPage,
                  ),
                title: 'Fiche du bien',
              },
              {
                path: 'modifier',
                canActivate: [permissionGuard('biens:read', 'biens:update')],
                loadComponent: () =>
                  import('./features/biens/asset-form-page').then((module) => module.AssetFormPage),
                title: 'Modifier le bien',
                data: { breadcrumb: 'Modifier' },
              },
            ],
          },
        ],
      },
      {
        path: 'transferts',
        data: { breadcrumb: 'Transferts' },
        children: [
          {
            path: '',
            pathMatch: 'full',
            canActivate: [permissionGuard('transferts:read')],
            loadComponent: () =>
              import('./features/transferts/transferts-list-page').then(
                (module) => module.TransfertsListPage,
              ),
            title: 'Transferts',
          },
          {
            path: 'nouveau',
            canActivate: [permissionGuard('transferts:read', 'transferts:create')],
            loadComponent: () =>
              import('./features/transferts/transfer-form-page').then(
                (module) => module.TransferFormPage,
              ),
            title: 'Nouveau transfert',
            data: { breadcrumb: 'Nouveau transfert' },
          },
          {
            path: ':id',
            data: { breadcrumb: 'Fiche du transfert' },
            children: [
              {
                path: '',
                pathMatch: 'full',
                canActivate: [permissionGuard('transferts:read')],
                loadComponent: () =>
                  import('./features/transferts/transfer-detail-page').then(
                    (module) => module.TransferDetailPage,
                  ),
                title: 'Fiche du transfert',
              },
              {
                path: 'modifier',
                canActivate: [permissionGuard('transferts:read', 'transferts:update')],
                loadComponent: () =>
                  import('./features/transferts/transfer-form-page').then(
                    (module) => module.TransferFormPage,
                  ),
                title: 'Modifier le transfert',
                data: { breadcrumb: 'Modifier' },
              },
            ],
          },
        ],
      },
      {
        path: 'inventaires',
        data: { breadcrumb: 'Inventaires' },
        children: [
          {
            path: '',
            pathMatch: 'full',
            canActivate: [permissionGuard('campagnes-inventaire:read')],
            loadComponent: () =>
              import('./features/inventaires/campaigns-list-page').then(
                (module) => module.CampaignsListPage,
              ),
            title: 'Inventaires',
          },
          {
            path: 'nouveau',
            canActivate: [
              permissionGuard('campagnes-inventaire:read', 'campagnes-inventaire:create'),
            ],
            loadComponent: () =>
              import('./features/inventaires/campaign-form-page').then(
                (module) => module.CampaignFormPage,
              ),
            title: 'Nouvelle campagne',
            data: { breadcrumb: 'Nouvelle campagne' },
          },
          {
            path: ':id',
            data: { breadcrumb: 'Fiche de la campagne' },
            children: [
              {
                path: '',
                pathMatch: 'full',
                canActivate: [permissionGuard('campagnes-inventaire:read')],
                loadComponent: () =>
                  import('./features/inventaires/campaign-detail-page').then(
                    (module) => module.CampaignDetailPage,
                  ),
                title: 'Fiche de la campagne',
              },
              {
                path: 'modifier',
                canActivate: [
                  permissionGuard('campagnes-inventaire:read', 'campagnes-inventaire:update'),
                ],
                loadComponent: () =>
                  import('./features/inventaires/campaign-form-page').then(
                    (module) => module.CampaignFormPage,
                  ),
                title: 'Modifier la campagne',
                data: { breadcrumb: 'Modifier' },
              },
            ],
          },
        ],
      },
      {
        path: 'amortissements',
        data: { breadcrumb: 'Amortissements' },
        canActivate: [permissionGuard('amortissements:read')],
        loadComponent: () =>
          import('./features/amortissements/depreciation-page').then(
            (module) => module.DepreciationPage,
          ),
        title: 'Amortissements',
      },
      {
        path: 'imports',
        data: { breadcrumb: 'Import / export' },
        canActivate: [anyPermissionGuard('import-export:importer', 'import-export:exporter')],
        loadComponent: () =>
          import('./features/imports/import-page').then((module) => module.ImportPage),
        title: 'Import de biens',
      },
      {
        path: 'referentiels',
        data: { breadcrumb: 'Référentiels', breadcrumbLink: false },
        children: [
          referential('sites', 'Sites', 'sites:read', () =>
            import('./features/referentials/sites/sites-page').then((module) => module.SitesPage),
          ),
          referential('localisations', 'Localisations', 'localisations:read', () =>
            import('./features/referentials/localisations/localisations-page').then(
              (module) => module.LocalisationsPage,
            ),
          ),
          referential('zones', 'Zones', 'zones:read', () =>
            import('./features/referentials/zones/zones-page').then((module) => module.ZonesPage),
          ),
          referential('emplacements', 'Emplacements', 'emplacements:read', () =>
            import('./features/referentials/emplacements/emplacements-page').then(
              (module) => module.EmplacementsPage,
            ),
          ),
          referential('services', 'Services', 'services:read', () =>
            import('./features/referentials/services/services-page').then(
              (module) => module.ServicesPage,
            ),
          ),
          referential('centres-couts', 'Centres de coûts', 'centres-couts:read', () =>
            import('./features/referentials/centres-couts/centres-couts-page').then(
              (module) => module.CentresCoutsPage,
            ),
          ),
          referential('fournisseurs', 'Fournisseurs', 'fournisseurs:read', () =>
            import('./features/referentials/fournisseurs/fournisseurs-page').then(
              (module) => module.FournisseursPage,
            ),
          ),
          referential('familles', 'Familles de biens', 'familles-biens:read', () =>
            import('./features/referentials/familles/familles-page').then(
              (module) => module.FamillesPage,
            ),
          ),
          referential('categories', 'Catégories de biens', 'categories-biens:read', () =>
            import('./features/referentials/categories/categories-page').then(
              (module) => module.CategoriesPage,
            ),
          ),
        ],
      },
      {
        path: 'admin',
        data: { breadcrumb: 'Administration', breadcrumbLink: false },
        children: [
          referential('utilisateurs', 'Utilisateurs', 'users:read', () =>
            import('./features/admin/users/users-page').then((module) => module.UsersPage),
          ),
          referential('roles', 'Rôles', 'roles:read', () =>
            import('./features/admin/roles/roles-page').then((module) => module.RolesPage),
          ),
          referential('parametres', 'Paramètres', 'parametres:read', () =>
            import('./features/admin/settings/settings-page').then((module) => module.SettingsPage),
          ),
          {
            path: 'audit',
            canActivate: [permissionGuard('audit:read')],
            loadComponent: () =>
              import('./features/admin/audit/audit-page').then((module) => module.AuditPage),
            title: 'Journal d’audit',
            data: { breadcrumb: 'Journal' },
          },
        ],
      },
      {
        path: 'interdit',
        loadComponent: () =>
          import('./features/auth/forbidden-page').then((module) => module.ForbiddenPage),
        title: 'Accès refusé',
        data: { breadcrumb: 'Accès refusé' },
      },
      {
        path: '**',
        loadComponent: () =>
          import('./features/auth/not-found-page').then((module) => module.NotFoundPage),
        title: 'Page introuvable',
        data: { breadcrumb: 'Page introuvable' },
      },
    ],
  },
];
