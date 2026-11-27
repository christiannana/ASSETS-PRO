# Matrice rôles × permissions

> Fichier généré par `npm run docs:roles` à partir de `src/database/seeds/permissions.catalog.ts`
> et `src/database/seeds/roles.matrix.ts`. Un test unitaire vérifie qu’il est à jour.

## Principes

- Une permission a la forme `ressource:action`, la ressource étant le premier segment de la route (`/biens/...` → `biens:*`).
- Chaque ressource CRUD dispose de `read`, `create`, `update`, `delete` et `restore`, plus ses actions spécifiques (section 6 de la spécification).
- Les permissions effectives d’un utilisateur sont l’**union** des permissions de ses rôles.
- `ADMIN` dispose toujours de **toutes** les permissions : le guard l’autorise sans consulter la matrice et `PUT /roles/:id/permissions` est refusé pour ce rôle.
- Les rôles initiaux sont des rôles **système** (non supprimables). Leurs permissions restent modifiables par un administrateur (sauf `ADMIN`) ; le seed ne réécrit jamais ces modifications et n’attribue, lors d’une nouvelle exécution, que les permissions nouvellement créées.
- Filtrage par site : un utilisateur non administrateur ne voit que les données des sites qui lui sont affectés (`users_sites`).

## Rôles initiaux

- **ADMIN** (Administrateur, 102 permissions) : Accès complet à l'application, y compris la sécurité et les paramètres.
- **GESTIONNAIRE_PATRIMOINE** (Gestionnaire du patrimoine, 92 permissions) : Gère les référentiels, les biens, les transferts, les inventaires, les amortissements et les imports / exports.
- **RESPONSABLE_SERVICE** (Responsable de service, 23 permissions) : Consulte le patrimoine, initie et valide les transferts de son périmètre, joint des documents et exporte.
- **AGENT_INVENTAIRE** (Agent d'inventaire, 15 permissions) : Réalise les scans des campagnes d'inventaire auxquelles il est affecté.
- **AUDITEUR** (Auditeur, 21 permissions) : Lecture seule sur l'ensemble des données, y compris le journal d'audit ; exports autorisés.

## Matrice (102 permissions)

| Permission | Libellé | ADMIN | GESTIONNAIRE_PATRIMOINE | RESPONSABLE_SERVICE | AGENT_INVENTAIRE | AUDITEUR |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| **users** | |  |  |  |  |  |
| `users:read` | Utilisateurs : consulter | ✔ | ✔ |  |  | ✔ |
| `users:create` | Utilisateurs : créer | ✔ |  |  |  |  |
| `users:update` | Utilisateurs : modifier | ✔ |  |  |  |  |
| `users:delete` | Utilisateurs : supprimer | ✔ |  |  |  |  |
| `users:restore` | Utilisateurs : restaurer | ✔ |  |  |  |  |
| **roles** | |  |  |  |  |  |
| `roles:read` | Rôles : consulter | ✔ | ✔ |  |  | ✔ |
| `roles:create` | Rôles : créer | ✔ |  |  |  |  |
| `roles:update` | Rôles : modifier | ✔ |  |  |  |  |
| `roles:delete` | Rôles : supprimer | ✔ |  |  |  |  |
| `roles:restore` | Rôles : restaurer | ✔ |  |  |  |  |
| **permissions** | |  |  |  |  |  |
| `permissions:read` | Permissions : consulter | ✔ | ✔ |  |  | ✔ |
| **parametres** | |  |  |  |  |  |
| `parametres:read` | Paramètres : consulter | ✔ | ✔ |  |  | ✔ |
| `parametres:update` | Paramètres : modifier | ✔ |  |  |  |  |
| **audit** | |  |  |  |  |  |
| `audit:read` | Journal d'audit : consulter | ✔ | ✔ |  |  | ✔ |
| **sites** | |  |  |  |  |  |
| `sites:read` | Sites : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `sites:create` | Sites : créer | ✔ | ✔ |  |  |  |
| `sites:update` | Sites : modifier | ✔ | ✔ |  |  |  |
| `sites:delete` | Sites : supprimer | ✔ | ✔ |  |  |  |
| `sites:restore` | Sites : restaurer | ✔ | ✔ |  |  |  |
| **localisations** | |  |  |  |  |  |
| `localisations:read` | Localisations : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `localisations:create` | Localisations : créer | ✔ | ✔ |  |  |  |
| `localisations:update` | Localisations : modifier | ✔ | ✔ |  |  |  |
| `localisations:delete` | Localisations : supprimer | ✔ | ✔ |  |  |  |
| `localisations:restore` | Localisations : restaurer | ✔ | ✔ |  |  |  |
| **zones** | |  |  |  |  |  |
| `zones:read` | Zones : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `zones:create` | Zones : créer | ✔ | ✔ |  |  |  |
| `zones:update` | Zones : modifier | ✔ | ✔ |  |  |  |
| `zones:delete` | Zones : supprimer | ✔ | ✔ |  |  |  |
| `zones:restore` | Zones : restaurer | ✔ | ✔ |  |  |  |
| **emplacements** | |  |  |  |  |  |
| `emplacements:read` | Emplacements : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `emplacements:create` | Emplacements : créer | ✔ | ✔ |  |  |  |
| `emplacements:update` | Emplacements : modifier | ✔ | ✔ |  |  |  |
| `emplacements:delete` | Emplacements : supprimer | ✔ | ✔ |  |  |  |
| `emplacements:restore` | Emplacements : restaurer | ✔ | ✔ |  |  |  |
| **services** | |  |  |  |  |  |
| `services:read` | Services : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `services:create` | Services : créer | ✔ | ✔ |  |  |  |
| `services:update` | Services : modifier | ✔ | ✔ |  |  |  |
| `services:delete` | Services : supprimer | ✔ | ✔ |  |  |  |
| `services:restore` | Services : restaurer | ✔ | ✔ |  |  |  |
| **centres-couts** | |  |  |  |  |  |
| `centres-couts:read` | Centres de coûts : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `centres-couts:create` | Centres de coûts : créer | ✔ | ✔ |  |  |  |
| `centres-couts:update` | Centres de coûts : modifier | ✔ | ✔ |  |  |  |
| `centres-couts:delete` | Centres de coûts : supprimer | ✔ | ✔ |  |  |  |
| `centres-couts:restore` | Centres de coûts : restaurer | ✔ | ✔ |  |  |  |
| **fournisseurs** | |  |  |  |  |  |
| `fournisseurs:read` | Fournisseurs : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `fournisseurs:create` | Fournisseurs : créer | ✔ | ✔ |  |  |  |
| `fournisseurs:update` | Fournisseurs : modifier | ✔ | ✔ |  |  |  |
| `fournisseurs:delete` | Fournisseurs : supprimer | ✔ | ✔ |  |  |  |
| `fournisseurs:restore` | Fournisseurs : restaurer | ✔ | ✔ |  |  |  |
| **familles-biens** | |  |  |  |  |  |
| `familles-biens:read` | Familles de biens : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `familles-biens:create` | Familles de biens : créer | ✔ | ✔ |  |  |  |
| `familles-biens:update` | Familles de biens : modifier | ✔ | ✔ |  |  |  |
| `familles-biens:delete` | Familles de biens : supprimer | ✔ | ✔ |  |  |  |
| `familles-biens:restore` | Familles de biens : restaurer | ✔ | ✔ |  |  |  |
| **categories-biens** | |  |  |  |  |  |
| `categories-biens:read` | Catégories de biens : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `categories-biens:create` | Catégories de biens : créer | ✔ | ✔ |  |  |  |
| `categories-biens:update` | Catégories de biens : modifier | ✔ | ✔ |  |  |  |
| `categories-biens:delete` | Catégories de biens : supprimer | ✔ | ✔ |  |  |  |
| `categories-biens:restore` | Catégories de biens : restaurer | ✔ | ✔ |  |  |  |
| **biens** | |  |  |  |  |  |
| `biens:read` | Biens : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `biens:create` | Biens : créer | ✔ | ✔ |  |  |  |
| `biens:update` | Biens : modifier | ✔ | ✔ |  |  |  |
| `biens:delete` | Biens : supprimer | ✔ | ✔ |  |  |  |
| `biens:restore` | Biens : restaurer | ✔ | ✔ |  |  |  |
| `biens:sortie` | Biens : enregistrer une sortie (cession, rebut, perte, vol) | ✔ | ✔ |  |  |  |
| `biens:annuler-sortie` | Biens : annuler une sortie | ✔ |  |  |  |  |
| **codes-barres** | |  |  |  |  |  |
| `codes-barres:read` | Codes-barres : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `codes-barres:create` | Codes-barres : créer | ✔ | ✔ |  |  |  |
| `codes-barres:update` | Codes-barres : modifier | ✔ | ✔ |  |  |  |
| `codes-barres:delete` | Codes-barres : supprimer | ✔ | ✔ |  |  |  |
| `codes-barres:restore` | Codes-barres : restaurer | ✔ | ✔ |  |  |  |
| **documents** | |  |  |  |  |  |
| `documents:read` | Documents : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `documents:create` | Documents : créer | ✔ | ✔ | ✔ | ✔ |  |
| `documents:update` | Documents : modifier | ✔ | ✔ |  |  |  |
| `documents:delete` | Documents : supprimer | ✔ | ✔ |  |  |  |
| `documents:restore` | Documents : restaurer | ✔ | ✔ |  |  |  |
| **transferts** | |  |  |  |  |  |
| `transferts:read` | Transferts : consulter | ✔ | ✔ | ✔ |  | ✔ |
| `transferts:create` | Transferts : créer | ✔ | ✔ | ✔ |  |  |
| `transferts:update` | Transferts : modifier | ✔ | ✔ | ✔ |  |  |
| `transferts:delete` | Transferts : supprimer | ✔ | ✔ |  |  |  |
| `transferts:restore` | Transferts : restaurer | ✔ | ✔ |  |  |  |
| `transferts:soumettre` | Transferts : soumettre | ✔ | ✔ | ✔ |  |  |
| `transferts:valider` | Transferts : valider | ✔ | ✔ | ✔ |  |  |
| `transferts:rejeter` | Transferts : rejeter | ✔ | ✔ | ✔ |  |  |
| `transferts:annuler` | Transferts : annuler | ✔ | ✔ | ✔ |  |  |
| `transferts:executer` | Transferts : exécuter | ✔ | ✔ |  |  |  |
| **campagnes-inventaire** | |  |  |  |  |  |
| `campagnes-inventaire:read` | Campagnes d'inventaire : consulter | ✔ | ✔ | ✔ | ✔ | ✔ |
| `campagnes-inventaire:create` | Campagnes d'inventaire : créer | ✔ | ✔ |  |  |  |
| `campagnes-inventaire:update` | Campagnes d'inventaire : modifier | ✔ | ✔ |  |  |  |
| `campagnes-inventaire:delete` | Campagnes d'inventaire : supprimer | ✔ | ✔ |  |  |  |
| `campagnes-inventaire:restore` | Campagnes d'inventaire : restaurer | ✔ | ✔ |  |  |  |
| `campagnes-inventaire:demarrer` | Campagnes d'inventaire : démarrer | ✔ | ✔ |  |  |  |
| `campagnes-inventaire:scanner` | Campagnes d'inventaire : scanner des biens | ✔ | ✔ |  | ✔ |  |
| `campagnes-inventaire:valider-ecarts` | Campagnes d'inventaire : valider les écarts | ✔ | ✔ |  |  |  |
| `campagnes-inventaire:appliquer-ecarts` | Campagnes d'inventaire : appliquer les écarts | ✔ | ✔ |  |  |  |
| `campagnes-inventaire:cloturer` | Campagnes d'inventaire : clôturer | ✔ | ✔ |  |  |  |
| `campagnes-inventaire:forcer-cloture` | Campagnes d'inventaire : forcer la clôture | ✔ | ✔ |  |  |  |
| **amortissements** | |  |  |  |  |  |
| `amortissements:read` | Amortissements : consulter | ✔ | ✔ | ✔ |  | ✔ |
| `amortissements:calculer` | Amortissements : calculer les dotations | ✔ | ✔ |  |  |  |
| `amortissements:verrouiller` | Amortissements : verrouiller un exercice | ✔ | ✔ |  |  |  |
| **import-export** | |  |  |  |  |  |
| `import-export:importer` | Import / export Excel : importer | ✔ | ✔ |  |  |  |
| `import-export:exporter` | Import / export Excel : exporter | ✔ | ✔ | ✔ |  | ✔ |
