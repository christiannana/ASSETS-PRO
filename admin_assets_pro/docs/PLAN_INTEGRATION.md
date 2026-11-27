# Plan d'intégration — ASSETS PRO Admin

Interface : **Angular Material** (thème clair, couleur `#0F6CBD`). PrimeNG n'est pas utilisé : aucune clé de licence.

Ce document est le cahier d'exécution de l'application `admin_assets_pro`. Une IA qui l'implémente travaille **une phase à la fois**, s'arrête à la fin de la phase, et ne commence pas la suivante. Chaque phase a un résultat visible, des fichiers, des interdits et une vérification.

L'API est déjà livrée dans `../api_assets_pro`. Ne pas la modifier pour « simplifier » le front. Si un champ manque, le lire dans l'API et s'y conformer.

Lectures obligatoires avant la phase 0 :

- ce fichier en entier ;
- `../api_assets_pro/docs/GUIDE.md` (acteurs, parcours, modules) ;
- `../api_assets_pro/README.md` (routes et exemples) ;
- `../api_assets_pro/docs/ROLES_PERMISSIONS.md` (qui voit quel bouton) ;
- `AGENTS.md` de ce projet (Angular 22 : standalone, signals, `input()` / `output()`, `inject()`, contrôle de flux `@if` / `@for`).

---

## 0. Règles qui ne se négocient pas

### 0.1 Produit

- Nom affiché : **ASSETS PRO**. Nom technique du dépôt : `admin_assets_pro`.
- Langue de l'interface : **français**. Formats : dates `jj/mm/aaaa`, montants avec séparateur de milliers et deux décimales, devise affichée à côté (souvent `XAF`, jamais codée en dur comme seule devise).
- Logo déjà déposé : `public/brand/logo.png` (engrenage bleu, dollar vert). Ne pas le redessiner, ne pas le recolorer. L'utiliser dans la barre latérale, l'écran de connexion et le favicon (le favicon peut rester une version réduite du même fichier).
- Public : les cinq rôles de l'API. L'écran s'adapte aux permissions de `GET /auth/me`. Un bouton d'action sans la permission correspondante n'est pas rendu. L'API reste l'autorité : un 403 ou un 404 est un cas normal, pas un bug à masquer par un contournement.

### 0.2 Design

Couleur primaire imposée : **`#0F6CBD`**.

| Jeton | Valeur | Usage |
| --- | --- | --- |
| `primary-50` | `#E8F3FC` | fond de sélection, bandeau léger |
| `primary-100` | `#C9E2F8` | hover léger |
| `primary-200` | `#93C4F1` | bordure active |
| `primary-300` | `#5CA6E6` | |
| `primary-400` | `#2B88D8` | |
| `primary-500` | `#0F6CBD` | boutons, liens, item de menu actif |
| `primary-600` | `#0C589A` | hover du bouton primaire |
| `primary-700` | `#0A457A` | |
| `primary-800` | `#08335B` | |
| `primary-900` | `#06243F` | texte sur fond clair si besoin, fond de barre latérale |
| `primary-950` | `#041628` | |
| `surface-page` | `#F4F7FB` | fond de page |
| `surface-card` | `#FFFFFF` | cartes, tableaux, tiroirs |
| `ink` | `#1B2430` | texte |
| `ink-muted` | `#5C6B7A` | labels, métadonnées |
| `line` | `#E4EAF1` | séparateurs |
| `success` | `#0F7B4C` | tags positifs |
| `warning` | `#B86E00` | avertissements |
| `danger` | `#C4314B` | suppressions, erreurs |

Le vert du dollar dans le logo n'est pas une seconde couleur de marque. Ne pas peindre l'application en vert.

Densité : **compacte et soignée**, pas une page marketing et pas une interface minuscule illisible.

- Hauteur de la barre du haut : 52 px.
- Largeur de la barre latérale : 248 px ouverte, 68 px repliée.
- Padding de page : 16 px (20 px à partir de 1280 px).
- Titres de page : 20 px, semibold, une seule ligne, avec le fil d'Ariane au-dessus en 12 px.
- Champs et boutons en densité Material compacte (échelle `-2`). Les boutons d'action de page sont des `mat-flat-button`. Les actions de ligne sont des `mat-icon-button`.
- Tableaux : lignes d'environ 40 px, en-tête fixe, actions en bout de ligne (icônes avec infobulle), pas une colonne de boutons texte.
- Rayon : 8 px pour les cartes, 6 px pour les champs.
- Une seule ombre légère sur les cartes (`0 1px 2px rgba(15, 23, 42, 0.06)`). Pas de dégradés décoratifs, pas de glassmorphism, pas d'illustrations stock.
- Police : `Source Sans 3` pour le texte, déjà lisible en français. Les chiffres des tableaux et des montants en `tabular-nums`.
- Contraste WCAG AA. Le blanc sur `#0F6CBD` passe. Ne pas mettre du gris clair sur du bleu.

Mise en page type d'un écran métier :

```
[ logo ASSETS PRO          ] [ recherche ] [ site ] [ compte ]
[ menu                     ] [ fil d'Ariane                          ]
[                          ] [ titre            actions à droite     ]
[                          ] [ filtres compacts, une ligne           ]
[                          ] [ tableau ou contenu                    ]
[                          ] [ pagination                           ]
```

Les formulaires de référentiel (site, fournisseur, catégorie…) s'ouvrent dans un **tiroir** à droite (420–480 px), pas dans une nouvelle page. Les sujets longs (bien, transfert, campagne, import) ont une **page**.

États obligatoires sur chaque écran de données : chargement (squelette local, trois barres grises), vide (phrase + action si l'utilisateur a le droit de créer), erreur (message de l'API + réessayer), succès (MatSnackBar, 4 secondes, bas-droite).

### 0.3 Technique

État actuel du dépôt : Angular CLI 22.0.4, application vide (`routes` vide, pas encore de Material). On reste sur cette majeure Angular. On n'ajoute pas PrimeNG.

- Rester sur les **composants standalone**. Ne pas écrire `standalone: true` (défaut). Ne pas forcer `OnPush` (défaut en v22).
- **Zoneless** : ne pas ajouter `zone.js`.
- Signals pour l'état local. `input()` / `output()`. `inject()`. Contrôle de flux `@if` / `@for` / `@switch`.
- Pas de `ngClass` ni de `ngStyle`.
- Lazy-loading de chaque feature (`loadComponent` / `loadChildren`).
- HttpClient avec `withFetch()`.
- Formulaires : spike en phase 1 avec les Signal Forms sur `matInput`, `mat-select` et `mat-datepicker`. S'ils se lient proprement, les adopter partout. Sinon, formulaires réactifs, et une note dans ce fichier. Ne pas mélanger les deux dans un même formulaire.
- TypeScript strict. Pas de `any`. Les types de réponse vivent dans `src/app/core/api/models/` et portent les **noms JSON de l'API** (`codeBien`, `motDePasse`, `valeurAcquisition`), pas une traduction anglaise.
- Les montants et les dates arrivent tels que l'API les envoie. Les afficher avec des pipes. Ne pas les recalculer (surtout pas l'amortissement).
- Importer Material **composant par composant** (`@angular/material/button`, `table`, `form-field`…). Pas d'import baril de toute la bibliothèque.

### 0.4 Angular Material

Bibliothèque d'interface : `@angular/material` et `@angular/cdk`, **la même version** que `@angular/core` déjà installé (`^22.0.0`). Pas de montée vers une autre majeure juste pour l'habillage. Pas de clé.

Installation : `ng add @angular/material`. Réponses au schematic : thème personnalisé, typographie oui, animations oui si elles sont proposées. Garder `provideAnimationsAsync()` s'il est ajouté. Ne pas ajouter `zone.js`.

Le thème se écrit en Sass. Renommer `src/styles.css` en `src/styles.scss` et mettre à jour `angular.json`.

```scss
@use '@angular/material' as mat;

html {
  color-scheme: light;
  @include mat.theme((
    color: (
      primary: mat.$azure-palette,
      theme-type: light,
    ),
    typography: (
      plain-family: 'Source Sans 3',
      brand-family: 'Source Sans 3',
      bold-weight: 600,
      medium-weight: 500,
      regular-weight: 400,
    ),
    density: (
      scale: -2,
    ),
  ));
}

:root {
  --mat-sys-primary: #0f6cbd;
  --mat-sys-on-primary: #ffffff;
  --mat-sys-primary-container: #e8f3fc;
  --mat-sys-on-primary-container: #06243f;
  --mat-sys-surface: #f4f7fb;
  --mat-sys-on-surface: #1b2430;
  --mat-sys-outline: #e4eaf1;
  --mat-sys-error: #c4314b;
}
```

La palette Azure sert de base. Les variables `--mat-sys-*` imposent ensuite le bleu `#0F6CBD` et les surfaces du tableau 0.2. Pas de thème sombre. Police chargée depuis Google Fonts : Source Sans 3 (400, 500, 600) et Material Symbols Outlined (20 px). Les icônes seules ont un `matTooltip` et un `aria-label`.

Le mot « toast » dans les phases suivantes désigne un `MatSnackBar`. Le « tiroir » est un `mat-sidenav` en `position="end"`, `mode="over"`, large de 440 px, local à la page : la barre latérale de navigation ne bouge pas.

### 0.5 Contrat HTTP avec l'API

Base : `http://localhost:3000`. Préfixe métier : `/api/v1`. Santé : `/api/health` (hors préfixe).

Développement : `proxy.conf.json` qui renvoie `/api` vers `http://localhost:3000`. Le client appelle donc des URL relatives `/api/v1/...` et `/api/health`. Ainsi pas de CORS en local. Documenter que `CORS_ORIGINS` de l'API doit contenir l'origine de production.

Authentification :

- `POST /api/v1/auth/login` avec `{ email, motDePasse }`.
- Réponse : `{ accessToken, refreshToken, tokenType, expiresIn, refreshExpiresIn, doitChangerMdp }`.
- En-tête suivant : `Authorization: Bearer <accessToken>`.
- Jeton expiré ou 401 `JETON_INVALIDE` : un seul `POST /api/v1/auth/refresh` avec `{ refreshToken }`, puis rejouer la requête. Si le refresh échoue, déconnexion et retour au login.
- Ne jamais renvoyer un refresh token déjà utilisé.
- `doitChangerMdp === true` : seules les routes `/compte/mot-de-passe` et la déconnexion. Un guard y force la navigation.
- Jeton d'accès en mémoire (signal). Refresh token en `sessionStorage` sous la clé `assets-pro.refresh`. Pas de `localStorage` (le poste partagé d'un inventaire ne doit pas garder la session après la fermeture de l'onglet).

Erreurs : lire `message` (français) et, s'il existe, `details.code`. Toast pour les erreurs d'action. Bandeau sur la page pour les erreurs de chargement. 404 sur une fiche : page « introuvable », pas une exception globale.

Listes : `{ data, meta: { total, page, limit, totalPages } }`. Envoyer `page` (à partir de 1), `limit` (20 par défaut, 50 proposé dans l'UI, jamais plus de 100), `sort` au format `champ:asc`, `search` quand l'API le prévoit.

Fichiers : `responseType: 'blob'`, nom de fichier depuis `Content-Disposition`, déclencher le téléchargement sans ouvrir l'URL dans un onglet public.

### 0.6 Interdits

- Pas de Swagger à consommer : il n'existe pas.
- Pas de calcul d'amortissement dans le navigateur.
- Pas de droit « deviné » à partir du nom du rôle. Uniquement la liste `permissions` de `/auth/me`.
- Pas de secret, de jeton ou de mot de passe dans les logs console au-delà du développement, et jamais dans un message à l'écran.
- Pas de nouvelle route API.
- Pas de seconde bibliothèque d'interface (pas de PrimeNG, pas de Tailwind, pas de Bootstrap). Angular Material et le CDK suffisent.
- Pas d'écran « à venir » vide dans le menu. Un item de menu n'apparaît que lorsque sa phase est livrée **ou** il est masqué par la permission. Ne pas livrer des entrées mortes.

---

## 1. Carte du produit

### 1.1 Navigation

Barre latérale, groupes dans cet ordre. Chaque item exige au moins une permission de lecture. Les actions à l'intérieur de l'écran exigent leur propre permission.

| Groupe | Item | Route | Permission de lecture |
| --- | --- | --- | --- |
| | Tableau de bord | `/` | `biens:read` |
| Patrimoine | Biens | `/biens` | `biens:read` |
| | Import / export | `/imports` | `import-export:importer` ou `import-export:exporter` |
| Mouvements | Transferts | `/transferts` | `transferts:read` |
| | Inventaires | `/inventaires` | `campagnes-inventaire:read` |
| Valeur | Amortissements | `/amortissements` | `amortissements:read` |
| Référentiels | Sites | `/referentiels/sites` | `sites:read` |
| | Localisations | `/referentiels/localisations` | `localisations:read` |
| | Zones | `/referentiels/zones` | `zones:read` |
| | Emplacements | `/referentiels/emplacements` | `emplacements:read` |
| | Services | `/referentiels/services` | `services:read` |
| | Centres de coûts | `/referentiels/centres-couts` | `centres-couts:read` |
| | Fournisseurs | `/referentiels/fournisseurs` | `fournisseurs:read` |
| | Familles | `/referentiels/familles` | `familles-biens:read` |
| | Catégories | `/referentiels/categories` | `categories-biens:read` |
| Administration | Utilisateurs | `/admin/utilisateurs` | `users:read` |
| | Rôles | `/admin/roles` | `roles:read` |
| | Paramètres | `/admin/parametres` | `parametres:read` |
| | Journal | `/admin/audit` | `audit:read` |

Le tableau de bord sans `biens:read` (cas rare) envoie vers la première route autorisée.

### 1.2 Qui voit quoi, en pratique

| Rôle | Menu visible | Actions typiques |
| --- | --- | --- |
| Administrateur | tout | comptes, paramètres, annulation de sortie, exécution des transferts |
| Gestionnaire du patrimoine | tout sauf la gestion des comptes et l'écriture des paramètres | créer les biens, exécuter les transferts, inventaires, amortissements, import |
| Responsable de service | tableau de bord, biens (lecture), transferts, inventaires (lecture), amortissements (lecture), référentiels (lecture), import/export (export) | créer et valider un transfert, joindre un document, exporter |
| Agent d'inventaire | biens (lecture), inventaires, référentiels de lieux (lecture) | scanner dans ses campagnes |
| Auditeur | lecture de presque tout, journal, exports | aucun bouton créer, modifier, supprimer, exécuter, calculer, verrouiller |

Le détail fin est la matrice. En cas de doute, la matrice gagne sur ce tableau.

### 1.3 Arborescence de code cible

```
src/app/
  core/
    api/            client HTTP, erreurs, modèles, pagination
    auth/           session, guards, interceptor, permissions
    layout/         coquille (barre, menu, fil d'Ariane)
    ui/             page-header, empty-state, confirm, money pipe, date pipe
  features/
    auth/           login, mot de passe, oubli
    dashboard/
    assets/
    transfers/
    campaigns/
    depreciation/
    import-export/
    referentials/   un dossier par ressource, un composant de liste partagé
    admin/          utilisateurs, rôles, paramètres, audit
```

Les features ne s'importent pas entre elles. Elles passent par `core`.

---

## 2. Les phases

Chaque phase se termine par : `npm run build` vert, parcours cliqué dans le navigateur, aucun jeton dans l'URL, aucun mot de passe dans le DOM après soumission.

### Phase 1 — Socle visuel et coquille

**But.** L'application a le visage d'ASSETS PRO, sans métier.

**Faire.**

- Installer Angular Material comme en 0.4. Aucune clé à demander.
- `provideHttpClient(withFetch())`, `provideRouter`, le thème Sass de la section 0.4, et `provideAnimationsAsync()` si le schematic l'a ajouté.
- `src/styles.scss` : fond `#F4F7FB`, texte `#1B2430`, police Source Sans 3, `font-variant-numeric: tabular-nums` sur les tableaux. Les boutons primaires sont plats, pas en relief.
- Remplacer le titre de `index.html` par `ASSETS PRO` et la langue par `fr`.
- Coquille : barre latérale avec le logo (32 px) et le wordmark « ASSETS PRO », bouton replier, barre du haut, zone `router-outlet`. Menu codé en dur avec les groupes de la section 1.1, tous désactivés sauf un item « Aperçu » qui montre la coquille. Cet item d'aperçu disparaît à la phase 4.
- Écran de connexion **statique** (pas encore branché) : carte centrée 400 px, logo, titre « ASSETS PRO », sous-titre « Administration du patrimoine », champs e-mail et mot de passe, bouton primaire pleine largeur « Se connecter ». Fond de page `#F4F7FB`, carte blanche.
- Relever le budget de build dans `angular.json` après la première mesure, au plus près du poids réel (ne pas le mettre à 10 Mo « pour que ça passe »).

**Ne pas faire.** Pas d'appel HTTP. Pas de feature métier.

**Vérifier.** Les deux écrans (coquille et login) à 1280 px et à 768 px. Le menu se replie. Le focus clavier est visible. Le contraste du bouton primaire est suffisant.

### Phase 2 — Client HTTP, session, gardes

**But.** On peut se connecter à la vraie API et rester connecté.

**Faire.**

- `ApiClient` : méthodes `get`, `post`, `patch`, `put`, `delete`. Préfixe `/api/v1`. Paramètres de query ignorés quand ils sont `null` ou `''`.
- `ApiError` normalisée : `status`, `message`, `code` (`details.code`), `requestId`.
- `SessionStore` (signal) : `accessToken`, `refreshToken`, `me`, `permissions` (un `Set`), `mustChangePassword`. Méthodes `has(permission)`, `hasEvery(...)`, `hasSome(...)`.
- Interceptor fonctionnel : pose le Bearer ; sur 401, un refresh **partagé** (une seule requête en vol si trois appels échouent ensemble) ; si le refresh échoue, `clear()` et navigation `/connexion`.
- `authGuard` : sans session, `/connexion`, en conservant `returnUrl`.
- `passwordGuard` : si `doitChangerMdp`, seulement `/compte/mot-de-passe`.
- `permissionGuard(perms)` : sinon page 403 dédiée, sobre, avec lien vers l'accueil autorisé.
- Login réel. Erreurs : message de l'API (« identifiants invalides », compte verrouillé). Pas de détail technique.
- Après login : `GET /auth/me`, puis `returnUrl` ou `/`.
- Déconnexion : `POST /auth/logout` avec le refresh token, puis `clear()`, même si l'appel échoue.
- Changement de mot de passe obligatoire et volontaire (même écran) : `ancienMotDePasse`, `nouveauMotDePasse`, confirmation locale. Politique rappelée sous le champ : 10 caractères, majuscule, minuscule, chiffre, symbole.
- Mot de passe oublié : `POST /auth/forgot-password`. Message unique : « Si un compte correspond à cette adresse, un message a été envoyé. » Réinitialisation : route `/reinitialiser-mot-de-passe` qui lit `token` dans la query et appelle `POST /auth/reset-password` avec `{ token, nouveauMotDePasse }`.
- `proxy.conf.json` et `ng serve` configuré avec ce proxy.

**Ne pas faire.** Pas de menu métier branché. Pas de refresh naïf qui boucle.

**Vérifier.** Login administrateur, rafraîchissement en supprimant le jeton d'accès à la main (l'appel suivant passe encore), mauvais mot de passe, déconnexion, parcours `doitChangerMdp` si le compte est neuf. Aucun token dans l'URL. Le refresh token n'apparaît pas dans un log.

### Phase 3 — Coquille branchée et tableau de bord

**But.** Le menu reflète la personne connectée. L'accueil donne une lecture du parc.

**Faire.**

- Menu filtré par `SessionStore.has`. Groupes vides retirés. Item actif selon l'URL.
- En-tête : nom et prénom, rôle principal (le premier de `/auth/me`), menu « Mot de passe » et « Se déconnecter ». Si `sitesAccessibles.tous` est faux, un sélecteur des sites de l'utilisateur, mémorisé en signal, réutilisé comme filtre par défaut des listes (sans interdire d'en changer). S'il n'a qu'un site, l'afficher en texte, pas en liste déroulante.
- Fil d'Ariane simple, déclaré dans les `data` de route.
- Tableau de bord, seulement avec `biens:read` :
  - `GET /biens/statistiques` ;
  - cartes de chiffres : nombre de biens, valeur d'acquisition, répartition par statut (tags de couleur fixes : stock bleu, service vert, maintenance ambre, sortis gris-rouge) ;
  - liens vers les listes filtrées (`/biens?statut=EN_SERVICE`).
- Page 403 et page 404 dans la coquille.

**Ne pas faire.** Pas de graphique lourd. Pas de deuxième appel qui reconstruit les statistiques à la main.

**Vérifier.** Un agent ne voit pas Amortissements ni Journal. Un auditeur ne voit pas de bouton d'écriture. Recharger la page restaure la session via le refresh token.

### Phase 4 — Le motif « référentiel », puis tous les référentiels

**But.** Un seul motif de liste, réutilisé neuf fois. C'est le patron de toute la suite.

**Écran type.**

- `PageHeader` : titre, sous-titre optionnel, bouton primaire « Nouveau » si `*:create`.
- Barre de filtres : recherche (debounce 300 ms), filtres spécifiques, bouton « Effacer ».
- `mat-table` avec `mat-sort` et `mat-paginator` : le tri et la page partent vers l'API (`page`, `limit`, `sort`). Le tableau n'a pas toutes les lignes en mémoire.
- Colonne d'actions : voir (si utile), modifier (`*:update`), supprimer (`*:delete`) avec un `MatDialog` de confirmation. Ligne supprimée logiquement : action « Restaurer » si le filtre « inclure les supprimés » est là **et** que l'API le permet.
- Tiroir de création / édition. Pied de tiroir fixe : Annuler, Enregistrer. Enregistrer désactivé tant que le formulaire est invalide. Erreur 409 affichée dans le tiroir (code déjà utilisé, élément encore référencé), pas seulement en toast.
- Toast de succès : « Site créé », « Fournisseur modifié ».

**Ordre de livraison**, parce que les suivants dépendent des précédents :

1. Sites, avec `GET /sites/:id/arborescence` en lecture dans un second onglet du tiroir ou un panneau sous la fiche (arbre localisation → zone → emplacement).
2. Localisations (filtre `siteId`), zones (filtre localisation), emplacements (filtre zone, type).
3. Centres de coûts, fournisseurs.
4. Services : choix du parent (sans cycle : l'API refusera, afficher le message), tiroir « Centres de coûts » qui envoie `PUT /services/:id/centres-couts` avec un seul `principal`.
5. Familles (nature), catégories (famille, préfixe, amortissable, mode, durée, taux).

Sélecteurs : `mat-select` quand la liste est courte (statuts, natures). `mat-autocomplete` quand elle peut grandir (biens, utilisateurs) : `limit=100` et la recherche serveur si l'API a `search`. Ne pas charger toute la base d'un coup.

**Vérifier.** Créer un site, une localisation, une zone, un emplacement, une famille, une catégorie, sans quitter le flux. Supprimer un site qui a une localisation montre le message 409 de l'API. Un responsable de service voit les listes et ne voit pas « Nouveau ».

### Phase 5 — Utilisateurs, rôles, paramètres

**But.** L'administrateur tient les comptes. Les autres n'entrent pas.

**Faire.**

- Utilisateurs : liste (`search`, `actif`), création (mot de passe initial, rôles, sites), édition, activer / désactiver / déverrouiller, suppression, restauration. `PUT` rôles et `PUT` sites sont des remplacements complets : le formulaire montre l'état courant et renvoie la liste entière.
- Ne pas proposer de retirer le dernier administrateur : si l'API répond 409, afficher son message.
- Rôles : liste, création, édition du libellé, matrice de cases à cocher groupée par ressource, `PUT /roles/:id/permissions`. Le rôle `ADMIN` : matrice en lecture seule, avec une phrase « Ce rôle a toujours toutes les permissions ».
- Paramètres : liste clé, description, valeur. Édition selon `type` (texte, nombre, booléen, JSON). Pas de bouton créer ni supprimer. Si `modifiable` est faux, champ désactivé. Après enregistrement, les écrans qui dépendent d'un paramètre (taille d'upload) relisent la valeur au prochain besoin, sans cache éternel.

**Vérifier.** Créer un gestionnaire limité à un site, se connecter avec lui, constater qu'il ne voit que ce site. Vérifier qu'il ne voit pas le menu Utilisateurs.

### Phase 6 — Biens

**But.** Le cœur du métier. Liste, fiche, création, modification, sortie.

**Liste.** Filtres de l'API réellement utiles dans l'UI, pas les vingt d'un coup au premier rendu : recherche, statut, état, catégorie, site, service, « avec code-barres ». Un bouton « Plus de filtres » ouvre les dates d'acquisition et la fourchette de valeurs. Tri par code, désignation, date, valeur. Export Excel de la liste courante si `import-export:exporter` et `biens:read` (`GET /import-export/biens/exporter` avec les mêmes filtres, sans pagination).

**Création et édition**, en page `/biens/nouveau` et `/biens/:id` :

- Identité : désignation, description, catégorie, état.
- Lieu : site → localisation → zone → emplacement, en cascade. Changer le site vide les niveaux d'en dessous.
- Affectation : service, centre de coûts, responsable, fournisseur.
- Achat : dates, valeur d'acquisition, devise (défaut : paramètre `devise_defaut`), facture, bon de commande, marque, modèle, numéro de série.
- Amortissement : affiché comme hérité de la catégorie, modifiable seulement si l'API l'accepte. Si 409 `AMORTISSEMENT_EXISTANT`, figer ces champs et l'expliquer.
- Envoi de `version` sur `PATCH`. Sur 409 `CONFLIT_VERSION`, proposer de recharger.

**Fiche.** En-tête : code bien, désignation, tags statut et état, valeur. Onglets :

- Résumé.
- Documents : liste, ajout (`multipart` champ `fichier`, `typeDocument`, `description`), téléchargement, retrait du lien. Taille max lue dans `taille_max_upload_mo`. Types acceptés : pdf, jpg, png, docx, xlsx.
- Code-barres : valeur active, image PNG, bouton « Remplacer » (`remplacer: true`) si `codes-barres:create`.
- Historique : `GET /biens/:id/historique`, tableau date, action, auteur, champs modifiés. Pas d'édition.
- Plan d'amortissement : seulement si `amortissements:read` (phase 9 peut enrichir ; en phase 6, un lien « Voir le plan » suffit s'il mène à un onglet déjà capable d'afficher `GET /biens/:id/plan-amortissement`).

**Sortie.** Action visible si `biens:sortie` et si le statut n'est pas terminal. Dialogue : motif (`CEDE`, `MIS_AU_REBUT`, `PERDU`, `VOLE`), date, valeur de cession si cession. Annulation de sortie visible seulement avec `biens:annuler-sortie`.

**Scan.** Champ dans la barre du haut (visible avec `biens:read`) : saisie d'un code, Entrée appelle `GET /biens/scan/:valeur` et ouvre la fiche. 404 : « Aucun bien pour ce code ».

**Vérifier.** Créer un bien de bout en bout sur l'emplacement créé en phase 4. Le code affiché vient de l'API. Deux onglets : modifier le même bien, le second reçoit le conflit de version. Un auditeur ouvre la fiche sans bouton Enregistrer.

### Phase 7 — Transferts

**But.** Le circuit complet, sans raccourci qui exécuterait depuis le brouillon.

**Liste.** Filtres statut, type, période, recherche sur la référence. Tags de statut de couleurs stables.

**Création.** Page assistée, trois blocs sur une seule page (pas un wizard de cinq écrans) :

1. Type et motif.
2. Destination (champs exigés selon le type, voir le guide API).
3. Biens : recherche et ajout, 500 maximum, pas de doublon. Retrait d'une ligne tant que c'est un brouillon.

**Fiche.** Référence, statut, demandeur, valideur, dates. Lignes. Boutons d'action selon le statut **et** la permission, une seule barre :

- Brouillon : modifier, soumettre, annuler, supprimer.
- Soumis : valider, rejeter (motif obligatoire), annuler. Masquer valider et rejeter si l'utilisateur connecté est le demandeur, même s'il a la permission (l'API répondrait 403).
- Validé : exécuter (gestionnaire ou admin), annuler.
- Terminal : aucune action d'écriture, documents encore consultables.

Chaque action envoie `version`. Confirmer l'exécution dans un dialogue qui rappelle le nombre de biens : c'est l'instant où les biens bougent.

Pièces jointes du transfert, mêmes règles que les documents de bien.

Export du bon si `import-export:exporter`.

**Vérifier.** Demandeur A soumet, responsable B valide, gestionnaire exécute. Le bien a changé d'emplacement. A ne peut pas valider sa demande. Un bien déjà dans un transfert soumis ne peut pas être ajouté à un autre : montrer le 409.

### Phase 8 — Inventaires

**But.** Préparer une campagne, suivre l'avancement, traiter les écarts. Le scan de masse reste d'abord un geste simple (le mobile fera le sien plus tard).

**Liste et création.** Libellé, dates, responsable, périmètres (site, localisation optionnelle, zone optionnelle), agents (utilisateur, rôle de campagne, zone optionnelle).

**Fiche** à onglets :

- Synthèse : statut, dates, bouton Démarrer / Clôturer / Annuler selon le circuit et les permissions. Clôture : case « Forcer » visible seulement avec `campagnes-inventaire:forcer-cloture`, avec une phrase claire (« les lignes non scannées passeront en non trouvé »).
- Avancement : chiffres de `GET …/avancement` (couverture, par zone, par agent) en barres de progression, pas en camembert.
- Lignes : filtre de statut, tableau.
- Écarts : valider une ligne, appliquer la sélection ou tous les écarts validés. Afficher `appliquees`, `sansEffet`, `ignorees` rendus par l'API.
- Documents et rapport Excel.

**Saisie d'un scan** (pour qu'un agent puisse travailler depuis l'admin) : un panneau « Scanner » avec code, lieu constaté, état, commentaire, photo optionnelle. Le résultat (trouvé, déplacé, surplus…) s'affiche immédiatement sous le formulaire. L'agent sans la zone reçoit le message 403, non une erreur générique.

**Vérifier.** Démarrer, scanner un bien au bon endroit (`TROUVE`) et un bien ailleurs (`DEPLACE`), valider, appliquer, voir l'emplacement du bien changer, clôturer.

### Phase 9 — Amortissements

**But.** Lancer un calcul, lire, verrouiller. Ne rien recalculer dans le front.

**Écran.** Sélecteur d'exercice (année civile). Filtres site, catégorie, centre de coûts, verrouillé, recherche.

- Bouton « Simuler » et « Calculer » si `amortissements:calculer`. La simulation est explicitement sans écriture : un bandeau « Simulation : rien n'a été enregistré » affiche `calcules`, `ignores` (avec le code : non amortissable, données incomplètes…), totaux.
- Le calcul réel confirme avant d'écrire.
- Tableau des lignes de `GET /amortissements?exercice=`, totaux de la réponse (pas la somme de la page), ventilations par catégorie et par centre de coûts sous le tableau.
- Bouton « Verrouiller l'exercice » si `amortissements:verrouiller`, avec dialogue. Après verrouillage, Calculer reste visible mais l'API répondra 409 : afficher « Cet exercice est verrouillé ».
- Depuis la fiche bien, onglet Plan : colonnes exercice, période, dotation, cumul, VNC, statut (`ENREGISTRE`, `VERROUILLE`, `PREVISIONNEL`), pastille si `ecart`.
- Export Excel de l'exercice.

**Vérifier.** Simuler puis calculer le même exercice : les chiffres se correspondent. Verrouiller, relancer, voir le refus. Un auditeur voit le tableau et aucun bouton.

### Phase 10 — Import de biens

**But.** Télécharger le modèle, simuler, exécuter, lire le rapport d'erreurs.

**Écran** `/imports` :

- Bouton « Télécharger le modèle ».
- Dépôt du fichier `.xlsx`, choix `SIMULATION` ou `EXECUTION`, case `partiel`, case codes-barres (cochée par défaut).
- Lancer. Afficher le job : statut, lignes totales, ok, en erreur.
- Tableau des erreurs (`ligne`, `colonne`, `message`), mention si `rapportTronque`.
- Lien « Ouvrir ce job » via `GET /import-export/jobs/:id`.
- Ne pas laisser croire qu'une simulation a créé des biens.

**Vérifier.** Fichier avec une ligne fausse en simulation : job en erreur, aucun bien créé. Puis un fichier valide en exécution : les biens apparaissent dans la liste.

### Phase 11 — Journal, finitions, accessibilité

**But.** L'auditeur lit l'histoire. L'application est tenable au quotidien.

**Faire.**

- Journal `GET /audit/biens` : filtres bien, utilisateur, action, période. Lecture seule. Lien vers la fiche bien.
- Relecture de tous les écrans contre la matrice : aucun bouton d'écriture pour l'auditeur, aucun menu mort.
- États vides, skeletons, focus, libellés de champs, infobulles sur les icônes seules, cibles de clic d'au moins 32 px même en densité compacte.
- Touche Échap ferme tiroir et dialogue.
- `prefers-reduced-motion` : couper les animations de tiroir.
- Titres de page uniques.
- Passer l'application au clavier sur le login, une liste, un tiroir, une fiche bien.

**Ne pas faire.** Pas de refonte visuelle. Pas de thème sombre.

**Vérifier.** `npm run build`. Parcours complet avec trois comptes (administrateur, gestionnaire d'un seul site, auditeur) : chacun voit ce que la matrice promet, le gestionnaire ne voit pas les biens de l'autre site, l'auditeur n'écrit rien.

---

## 3. Correspondance écran → API

À utiliser telle quelle. Les corps détaillés sont dans le README de l'API. Si un nom de champ contredit le README, **le README et le DTO gagnent** : ouvrir le DTO dans `api_assets_pro/src` et copier le nom JSON.

| Écran | Lecture | Écriture |
| --- | --- | --- |
| Login | | `POST /auth/login` |
| Session | `GET /auth/me` | `POST /auth/refresh`, `POST /auth/logout` |
| Mot de passe | | `POST /auth/change-password`, `POST /auth/forgot-password`, `POST /auth/reset-password` |
| Tableau de bord | `GET /biens/statistiques` | |
| Biens | `GET /biens`, `GET /biens/:id`, `GET /biens/scan/:valeur` | `POST /biens`, `PATCH /biens/:id`, `DELETE`, `POST …/restore`, `POST …/sortie`, `POST …/annuler-sortie` |
| Documents du bien | `GET /biens/:id/documents` | `POST` multipart, `DELETE …/documents/:documentId`, `GET /documents/:id/download` |
| Code-barres | `GET /codes-barres/:id/image` | `POST /biens/:id/code-barre` |
| Historique bien | `GET /biens/:id/historique` | |
| Transferts | `GET /transferts`, `GET /transferts/:id` | `POST`, `PATCH`, `POST …/soumettre`, `…/valider`, `…/rejeter`, `…/annuler`, `…/executer` |
| Inventaires | `GET /campagnes-inventaire`, `GET …/:id`, `GET …/lignes`, `GET …/avancement`, `GET …/ecarts` | `POST`, `PUT …/perimetres`, `PUT …/agents`, `POST …/demarrer`, `…/scans`, `…/cloturer`, `…/annuler`, `POST …/ecarts/:ligneId/valider`, `POST …/ecarts/appliquer` |
| Amortissements | `GET /amortissements`, `GET /biens/:id/plan-amortissement` | `POST /amortissements/calculer`, `POST /amortissements/exercices/:exercice/verrouiller` |
| Import | `GET /import-export/biens/modele`, `GET /import-export/jobs/:id` | `POST /import-export/biens/importer` |
| Exports | `GET …/biens/exporter`, `…/amortissements/exporter`, `…/transferts/:id/exporter`, `GET /campagnes-inventaire/:id/rapport` | |
| Référentiels | `GET` et `GET /:id` de chaque ressource | `POST`, `PATCH`, `DELETE`, `POST /:id/restore`, plus `GET /sites/:id/arborescence` et `PUT /services/:id/centres-couts` |
| Utilisateurs | `GET /users` | `POST`, `PATCH`, `DELETE`, `restore`, `activer`, `desactiver`, `deverrouiller`, `PUT …/roles`, `PUT …/sites` |
| Rôles | `GET /roles`, `GET /permissions` | `POST`, `PATCH`, `DELETE`, `PUT /roles/:id/permissions` |
| Paramètres | `GET /parametres` | `PUT /parametres/:cle` |
| Journal | `GET /audit/biens` | aucune |

---

## 4. Composants Angular Material à employer

| Besoin | Composant |
| --- | --- |
| Bouton de page | `mat-flat-button` color primary |
| Action secondaire | `mat-stroked-button` ou `mat-button` |
| Action de ligne | `mat-icon-button` + Material Symbols + `matTooltip` |
| Champ texte, recherche | `mat-form-field` appearance outline, `matInput` |
| Mot de passe | `matInput` type password, suffixe œil pour afficher. Pas de jauge. |
| Liste courte, liste multiple | `mat-select`, `multiple` pour les rôles et les sites |
| Liste longue | `mat-autocomplete` |
| Date | `mat-datepicker`, `MAT_DATE_LOCALE` à `fr-FR`, adaptateur date natif |
| Nombre et montant | `matInput` avec `inputmode="decimal"`, affichage via le pipe monnaie |
| Case, interrupteur | `mat-checkbox`, `mat-slide-toggle` |
| Zone de texte | `textarea` `matInput` |
| Tableau | `mat-table`, `mat-sort`, `mat-paginator` |
| Tag de statut | `mat-chip` set disabled, couleur du dictionnaire de la section 5 |
| Tiroir | `mat-sidenav` `position="end"` `mode="over"` |
| Confirmation | `MatDialog` étroit, deux boutons |
| Toast | `MatSnackBar`, 4 s, bas-droite |
| Menu compte | `mat-menu` |
| Onglets | `mat-tab-group` |
| Fichier | `input type="file"` dans un `mat-form-field`, un fichier à la fois |
| Progression inventaire | `mat-progress-bar` mode determinate |
| Chargement de page | composant local `.skeleton`, pas une dépendance |
| Infobulle | `matTooltip` |
| Fil d'Ariane | `nav` locale dans `core/ui`, liens Angular |

Ne pas utiliser : des `mat-card` empilées pour une liste qui devrait être un tableau, un `MatDialog` pour un formulaire de plus de quatre champs (prendre le tiroir), `mat-expansion-panel` décoratif, une grille de cartes « dashboard » à la place des chiffres demandés en phase 3.

---

## 5. Statuts et couleurs (stables dans toute l'application)

| Valeur | Libellé | Couleur du tag |
| --- | --- | --- |
| `EN_STOCK` | En stock | bleu primaire |
| `EN_SERVICE` | En service | succès |
| `EN_MAINTENANCE` | En maintenance | ambre |
| `CEDE` | Cédé | neutre |
| `MIS_AU_REBUT` | Mis au rebut | danger |
| `PERDU` | Perdu | danger |
| `VOLE` | Volé | danger |
| `BROUILLON` | Brouillon | neutre |
| `SOUMIS` | Soumis | bleu |
| `VALIDE` | Validé | succès |
| `REJETE` | Rejeté | danger |
| `ANNULE` | Annulé | neutre |
| `EXECUTE` | Exécuté | primaire foncé |
| `PLANIFIEE` | Planifiée | neutre |
| `EN_COURS` | En cours | bleu |
| `CLOTUREE` | Clôturée | succès |
| `ANNULEE` | Annulée | neutre |
| `TROUVE` | Trouvé | succès |
| `DEPLACE` | Déplacé | ambre |
| `ETAT_DIFFERENT` | État différent | ambre |
| `NON_TROUVE` | Non trouvé | danger |
| `SURPLUS` | Surplus | bleu |
| `A_VERIFIER` | À vérifier | neutre |

Un dictionnaire unique `src/app/core/ui/labels.ts` fait ce travail. Pas de libellé d'énumération recopié dans les templates.

---

## 6. Comment une IA doit exécuter ce plan

1. Lire la phase et ses interdits. Relire la section 0 si quelque chose semble à inventer.
2. Implémenter seulement cette phase.
3. Lancer `npm run build`. Corriger jusqu'au vert.
4. Vérifier dans le navigateur le parcours écrit dans « Vérifier », avec l'API locale (`npm run start:dev` dans `api_assets_pro`, base déjà migrée et seedée).
5. S'arrêter. Résumer ce qui est livré, ce qui a été vu à l'écran, et les écarts. Attendre l'ordre de passer à la phase suivante.

Ne pas « prendre de l'avance » sur la phase suivante sous prétexte que le composant est facile. Le motif de la phase 4 doit être stable avant les biens, et les biens avant les transferts.

Si l'API répond autre chose que ce que ce plan décrit, croire l'API et noter l'écart en une ligne dans ce fichier, section « Écarts constatés » (vide au départ). Ne pas modifier l'API dans la même phase.

### Écarts constatés

- Phase 4 — Aucune des 9 listes de référentiels n'a de filtre « inclure les supprimés » : l'action « Restaurer » n'est donc pas proposée (règle du plan : seulement si le filtre existe et que l'API l'autorise).
- Phase 4 — Les lignes renvoyées par l'API ne portent que l'identifiant du parent (`siteId`, `localisationId`, `zoneId`, `parentId`, `familleId`), pas son nom. Les colonnes « Site », « Zone », « Famille »… sont remplies par un service de libellés (`core/api/lookups.ts`) : une liste de 100 éléments au plus, puis une requête `GET /<ressource>/:id` par libellé absent, une seule fois.
- Phase 4 — Les listes déroulantes de parents (site, localisation, zone, famille, service, centre de coûts) chargent au plus 100 éléments (limite de l'API), triés par code. Au-delà, le parent déjà choisi reste affiché mais on ne peut pas en choisir un autre qui dépasse les 100 premiers. La recherche serveur dans une liste déroulante (`mat-autocomplete`) viendra avec les biens et les utilisateurs (phases 5 et 6), seuls cas où la liste peut vraiment grandir.
- Phase 4 — Zones et emplacements : le formulaire propose d'abord le niveau du dessus (site pour une zone, localisation pour un emplacement) pour filtrer la liste des parents ; ce champ de filtrage n'est pas envoyé à l'API. En modification, il est retrouvé par `GET /localisations/:id` ou `GET /zones/:id`.
- Phase 4 — Un site n'a pas d'action « Modifier » pour un profil en lecture seule, mais une action « Voir » qui ouvre l'arborescence `GET /sites/:id/arborescence` (localisation → zone → emplacement) ; un administrateur la trouve dans l'onglet « Arborescence » du formulaire de modification.
- Phase 4 — Services : le champ `responsableId` n'est ni affiché ni modifié (il demande la liste des utilisateurs, phase 6) ; l'API le conserve tel quel. Les centres de coûts d'un service s'éditent dans un second tiroir (`PUT /services/:id/centres-couts`), avec un seul `principal` garanti par l'écran.
- Phase 4 — `ApiError` porte désormais `fields` (détails de validation par champ) et `dependances` (éléments liés d'une suppression refusée en 409) ; ils s'affichent dans le tiroir ou dans la boîte de confirmation, pas seulement dans un toast.
- Phase 4 — Les noms de permissions suivent les ressources de l'API : `familles-biens:*` et `categories-biens:*` (routes `/familles-biens` et `/categories-biens`), alors que les pages de l'application s'appellent `/referentiels/familles` et `/referentiels/categories`.
- Phase 5 — GET /permissions renvoie un tableau simple (pas d'enveloppe data/meta), au contraire des listes paginées. La matrice des permissions est construite à partir de ce catalogue : ressource = préfixe du code (sites:read donne la ligne « Sites »), action = suffixe ; aucune liste de ressources n'est écrite en dur. Les noms de colonnes viennent du libellé de l'API (« Sites : lecture »).
- Phase 5 — La liste GET /users ne contient pas les sites de l'utilisateur, seulement GET /users/:id : le tiroir de modification charge le détail et reste non enregistrable tant qu'il n'est pas arrivé, pour ne pas écraser les sites par une liste vide (PUT /users/:id/sites remplace tout). Les rôles et sites d'un utilisateur sont des mat-select multiple limités à 100 éléments (limite de l'API) ; les valeurs déjà attribuées restent proposées au-delà. mat-autocomplete n'a pas été nécessaire : 50 rôles et 100 sites au plus.
- Phase 5 — À la modification d'un utilisateur, l'écran n'appelle que ce qui a changé : PATCH /users/:id pour l'identité, PUT …/roles, PUT …/sites. Les trois appels ne sont pas atomiques : si le deuxième échoue, le premier est déjà enregistré ; le tiroir reste ouvert avec le message de l'API et l'enregistrement peut être relancé.
- Phase 5 — Les actions que l'API refuse sur son propre compte (désactiver, supprimer : ACTION_SUR_PROPRE_COMPTE) ne sont pas proposées sur la ligne de l'utilisateur connecté ; de même « Supprimer » n'est pas proposé sur un rôle système (ROLE_SYSTEME). Les 409 restants (DERNIER_ADMINISTRATEUR, ADMINISTRATEUR_REQUIS, ROLE_UTILISE) s'affichent avec le message de l'API.
- Phase 5 — « Inclure les supprimés » existe pour les utilisateurs et les rôles (inclureSupprimes) : la liste propose « Sans les supprimés » / « Avec les supprimés », et une ligne supprimée n'offre que « Restaurer » (POST /:id/restore, permission restore). La liste partagée des référentiels a été généralisée pour cela (identifiant, verbe PUT, actions de ligne directes, restauration, largeur du tiroir) sans changer le comportement des neuf référentiels de la phase 4.
- Phase 5 — Paramètres : la ressource n'a pas d'id mais une cle, modifiée par PUT /parametres/:cle. Un paramètre non modifiable (modifiable: false) s'ouvre en lecture seule (champ désactivé, pas de bouton Enregistrer). Les valeurs sont contrôlées par l'API clé par clé (422 avec son message affiché) ; l'écran ne vérifie que le type (nombre, JSON valide). Seule exception de présentation : amortissement_prorata (MOIS ou JOUR) est une liste déroulante. Aucun cache n'existe encore côté application : rien à invalider après enregistrement.
- Phase 5 — Le mot de passe initial d'un nouvel utilisateur suit la même politique que l'API (10 à 128 caractères, majuscule, minuscule, chiffre, symbole) avec un bouton « afficher » ; l'utilisateur devra le changer à sa première connexion (doitChangerMdp).
- Phase 5 — L'avertissement du build sur le budget du bundle initial (705 kB pour 500 kB) n'est pas dû à cette phase : les pages d'administration sont chargées à la demande et ne pèsent pas sur le bundle initial. À traiter en phase 11 (finitions).
- Phase 6 — La modification d'un bien est à `/biens/:id/modifier` et la fiche à `/biens/:id` (le plan plaçait les deux sous `:id`). Le formulaire de création est à `/biens/nouveau`.
- Phase 6 — Le détail `GET /biens/:id` ne donne ni le site, ni la localisation, ni la zone : en modification, la cascade site, localisation, zone, emplacement est reconstruite depuis `emplacementId` (4 `GET`, `features/biens/place.ts`). Le même libellé de lieu sert à la fiche.
- Phase 6 — Le détail n'expose pas l'identifiant du code-barres actif : l'image (`GET /codes-barres/:id/image`) n'est affichable qu'immédiatement après « Remplacer le code-barres » ou la génération ; sinon l'onglet montre la valeur et le type, avec une phrase qui l'explique.
- Phase 6 — `numeroFacture` et `numeroBonCommande` ne figurent pas dans le détail : en modification ces deux champs démarrent vides et ne sont envoyés que s'ils sont remplis, pour ne jamais effacer la valeur de l'API.
- Phase 6 — Le `PATCH` n'envoie que les champs modifiés, plus `version`. Après un 409 `AMORTISSEMENT_EXISTANT`, les sept champs d'amortissement sont gelés (désactivés, valeur d'origine) et plus jamais envoyés ; le reste du bien peut être enregistré. Un 409 `CONFLIT_VERSION` affiche un bandeau « Recharger le bien ».
- Phase 6 — La catégorie ne peut pas changer après la création (absente du DTO de modification) : le champ est désactivé en modification. Les listes de choix (catégorie, site, service, fournisseur…) restent limitées à 100 éléments ; `mat-autocomplete` n'a pas été nécessaire.
- Phase 6 — Le sélecteur de responsable (`GET /users`) n'existe qu'avec `users:read` ; sans elle la fiche affiche « Non affiché avec vos droits » et le formulaire garde la valeur d'origine. La taille maximale d'envoi de document (`GET /parametres/taille_max_upload_mo`) n'est lue qu'avec `parametres:read` ; sans elle l'écran laisse l'API refuser un fichier trop gros. Les extensions (PDF, JPG, PNG, DOCX, XLSX) sont vérifiées côté écran en plus de l'attribut `accept`.
- Phase 6 — Pas de filtre « supprimés », ni de suppression/restauration de bien dans l'écran (hors périmètre du plan). L'historique est affiché dans l'ordre de l'API (du plus ancien au plus récent). Le tri de la liste se fait par un sélecteur « Trier par » (dont la date d'acquisition) et un bouton d'ordre, pas par les en-têtes de colonnes.
- Phase 6 — `GET /biens/scan/:valeur` décode deux fois la valeur : l'écran l'encode deux fois (`encodeURIComponent` imbriqué) pour qu'un code contenant `/` ou `%` arrive intact. 404 : « Aucun bien pour ce code. » ; 409 (code désactivé) : message de l'API.
- Phase 6 — Les erreurs d'un téléchargement (`responseType: 'blob'`) arrivent en Blob : un intercepteur (`blob-error.interceptor.ts`) les relit en JSON pour que le message de l'API s'affiche comme partout ailleurs.
- Phase 6 — L'onglet « Plan d'amortissement » n'affiche que les valeurs de l'API (aucun calcul côté écran) ; les 422 `BIEN_NON_AMORTISSABLE` et `DONNEES_INCOMPLETES` s'affichent comme une information, pas comme une erreur.
- Phase 6 — Le sélecteur de date d'Angular Material lisait « 15/03/2026 » en format américain (mois 15, date invalide, formulaire bloqué sans message). `FrenchDateAdapter` (`core/ui/french-date-adapter.ts`) lit `jj/mm/aaaa` (séparateurs `/`, `-`, `.`) et `aaaa-mm-jj`, refuse les jours inexistants, et remplace `provideNativeDateAdapter()`. Les dates restent `AAAA-MM-JJ` côté API, sans passage par `toISOString`.
- Phase 6 — Le fil d'Ariane répétait la page (« Biens › Biens ») : une route enfant sans chemin hérite des données de son parent. `buildCrumbs` ignore désormais une miette dont l'URL est celle de la précédente (tous les écrans à enfant vide, y compris ceux des phases 4 et 5, en profitent).
- Phase 6 — Vérifié sur une API simulée (comptes fictifs, aucun accès à la vraie API) : création, modification, conflit de version, gel de l'amortissement, documents (envoi, téléchargement, retrait), code-barres, historique, plan (y compris 422), sortie et annulation, scan (trouvé, 404, 409), export filtré, `?statut=`, compte lecture seule. Une passe sur la vraie API avec un compte de test reste à faire (comme pour les phases 3 à 5).
- Phase 7 — Le motif d'un transfert est obligatoire (1 à 2000 caractères) à la création comme à la modification ; la liste et la fiche peuvent pourtant renvoyer `motif: null` pour un ancien enregistrement, affiché « — ».
- Phase 7 — Le responsable de service n'a pas `users:read` : il ne peut pas choisir de responsable. Le type « Affectation » n'est donc proposé qu'avec `users:read` (sauf sur un brouillon déjà de ce type) et la page l'explique ; sans `users:read`, le champ Responsable est masqué (il reste envoyé tel quel si le brouillon en avait un).
- Phase 7 — Les documents suivent les règles de l'API et non « statut terminal = aucune écriture » : ajout permis sauf transfert annulé, retrait refusé sur un transfert exécuté ou annulé. Un transfert annulé affiche une phrase à la place du formulaire d'ajout.
- Phase 7 — Pas de suppression ni de restauration pour un transfert rejeté ou annulé, et pas de filtre « supprimés » : le plan ne les demande pas. « Supprimer » n'est offert que sur un brouillon (avec `transferts:delete`).
- Phase 7 — Le `PATCH` envoie toujours `version`, `type`, `motif` et les trois destinations (`null` pour vider : l'API fusionne les champs absents avec les anciens) ; les biens ne partent que s'ils ont changé. Un retour efface le responsable et l'emplacement choisi quand on passe au type « Retour ».
- Phase 7 — La recherche de biens à ajouter grise côté écran les biens déjà dans le brouillon et ceux sortis du patrimoine ; l'écran ne sait pas qu'un bien est déjà dans un autre transfert soumis ou validé : le 409 `BIEN_DANS_TRANSFERT_ACTIF` (« Le bien X figure déjà dans le transfert Y, en cours. ») s'affiche à l'enregistrement, dans un bandeau ramené à l'écran.
- Phase 7 — Valider et rejeter sont masqués au demandeur (la fiche compare `demandeur.id` à `GET /auth/me`) ; l'exécution n'a pas de garde équivalente dans l'API, un gestionnaire peut donc exécuter sa propre demande validée par un autre.
- Phase 7 — Le composant de documents est partagé (`core/ui/documents-panel`, il remplace `features/biens/asset-documents`) pour que les biens et les transferts l'utilisent sans qu'une feature importe l'autre. La liste des transferts et le formulaire importent toujours `features/referentials/shared` (filtres, `lookupOptions`, `form-utils`) : à déplacer dans `core` en phase 11, comme pour la phase 6.
- Phase 7 — Le bon de transfert (`GET /import-export/transferts/:id/exporter`, `import-export:exporter` et `transferts:read`) est téléchargé sous `transfert-<référence>.xlsx`. Le tri de la liste se fait par un sélecteur « Trier par » (date de demande, référence, statut, création) et un bouton d'ordre ; le filtre de période envoie `du`/`au` en `AAAA-MM-JJ`.
- Phase 7 — Vérifié sur une API simulée (comptes fictifs, aucun accès à la vraie API) : demandeur A (gestionnaire) crée, modifie, soumet ; responsable B valide (A n'a ni « Valider » ni « Rejeter ») ; le gestionnaire exécute et le bien change d'emplacement ; rejet avec motif obligatoire, annulation, suppression d'un brouillon, conflit de version dans un dialogue, 409 d'un bien déjà réservé, retour limité aux entrepôts sans responsable, filtres de la liste, documents (ajout sur un transfert exécuté, phrase sur un transfert annulé), export, compte lecture seule. Une passe sur la vraie API reste à faire (comme pour les phases 3 à 6).
- Phase 8 — Le périmètre est facultatif à la création (l'API l'accepte vide) mais obligatoire pour démarrer : la fiche et le formulaire le disent, et « Démarrer » renvoie `PERIMETRE_MANQUANT` / `PERIMETRE_VIDE` tels quels. Le périmètre ne se modifie qu'en « Planifiée » ; les agents se modifient en « Planifiée » et « En cours ». En « En cours », le libellé et la date de début sont verrouillés (l'API ne garde que description, date de fin et responsable).
- Phase 8 — L'enregistrement d'une modification enchaîne `PATCH` (champs changés seulement, avec `version`), `PUT …/perimetres`, `PUT …/agents` : trois appels, sans transaction. Après chaque étape réussie l'écran se met à jour ; si l'API répond `ZONE_HORS_PERIMETRE` sur le périmètre, les agents sont enregistrés d'abord. Un échec au milieu laisse les étapes déjà faites enregistrées et le dit dans le bandeau.
- Phase 8 — Le sélecteur d'agents liste les 100 premiers utilisateurs actifs (`users:read` requis) : l'API refuse (422 `AGENT_SANS_DROIT_DE_SCAN`) ceux qui n'ont pas `campagnes-inventaire:scanner`, le message est affiché tel quel. Les zones proposées à un agent sont celles des sites du périmètre ; l'API fait foi (`ZONE_HORS_PERIMETRE`).
- Phase 8 — « Annuler la campagne » exige `campagnes-inventaire:update` (et non une permission « annuler » qui n'existe pas) ; le motif facultatif est ajouté à la description par l'API. Supprimer n'est offert qu'en « Planifiée » ou « Annulée » (`campagnes-inventaire:delete`) ; pas de restauration ni de filtre « supprimés » (non demandés).
- Phase 8 — « Forcer la clôture » n'apparaît qu'avec `campagnes-inventaire:forcer-cloture` ; sans ce droit, le dialogue dit qu'il faut scanner les lignes restantes et le bouton « Clôturer » reste inactif tant qu'il en reste. La phrase « les lignes non scannées passeront en non trouvé » accompagne la case.
- Phase 8 — Valider un écart se fait ligne par ligne, sans commentaire (le plan ne demande ni validation en masse ni commentaire) ; seuls les écarts validés et non appliqués sont cochables. « Appliquer tous les écarts validés » compte `résumé.valides − résumé.appliques`. Le résultat (`appliquees`, `sansEffet`, `ignorees` avec une raison en français par code) reste affiché au-dessus du tableau jusqu'à fermeture.
- Phase 8 — Un bouton de téléchargement de la photo d'une ligne (`GET /documents/:id/download`, `documents:read`) a été ajouté à l'onglet Lignes ; le plan ne le citait pas. Le rapport Excel est `GET /campagnes-inventaire/:id/rapport` (`import-export:exporter` et `campagnes-inventaire:read`), enregistré sous `rapport-<code>.xlsx`.
- Phase 8 — Les onglets Avancement, Lignes et Écarts n'existent pas en « Planifiée » (aucune ligne n'est générée) ; l'onglet Scanner n'existe qu'en « En cours » avec `campagnes-inventaire:scanner`. Le scan envoie du JSON, ou du multipart seulement quand une photo (JPEG/PNG) est choisie ; le lieu constaté reste choisi d'un scan à l'autre et le code est vidé et refocalisé. L'erreur 403 d'un agent hors zone (« Vous n'êtes pas affecté à la zone de cet emplacement. ») s'affiche au-dessus du formulaire, le code saisi est conservé.
- Phase 8 — L'avancement est dessiné en barres (`app-progress-bar`, `core/ui`), jamais en camembert ; les chiffres de `GET …/avancement` (global, par statut, par zone, par agent) viennent de l'API. Le composant de documents est celui de `core/ui`. Les écrans de `features/inventaires` importent encore `features/referentials/shared` (filtres, `lookupOptions`, `form-utils`) : à déplacer dans `core` en phase 11, comme pour les phases 6 et 7.
- Phase 8 — Vérifié sur une API simulée (comptes fictifs, aucun accès à la vraie API) : gestionnaire crée une campagne (périmètre + agent), la démarre (24 lignes), scanne un bien au bon endroit (« Trouvé ») et un autre ailleurs (« Déplacé »), valide puis applique l'écart (l'emplacement du bien change), clôture ; sans `forcer-cloture` la case est absente, avec elle la clôture forcée passe les lignes restantes en écarts « non trouvé » (appliquer la sélection → « sans effet ») ; agent hors zone : message 403 affiché ; campagne en cours : champs verrouillés à la modification ; création depuis le formulaire. Une passe sur la vraie API reste à faire (comme pour les phases 3 à 7), notamment les règles de visibilité par site, la photo d'un scan en multipart et l'export Excel.
- Phase 9 — « Simuler » et « Calculer » n'envoient que l'exercice et les filtres Site et Catégorie : l'API de calcul n'accepte rien d'autre. Le dialogue de confirmation de « Calculer » dit quel périmètre sera calculé et que les filtres centre de coûts, verrouillage et recherche ne s'y appliquent pas.
- Phase 9 — « Simuler » ne demande aucune confirmation et n'actualise pas le tableau ; le bandeau « Simulation : rien n'a été enregistré » reste affiché avec les chiffres (`calcules`, `inchanges`, `verrouilles`, `supprimes`, `ignores`), la liste des biens ignorés (raison en français + code technique) et le détail des lignes. Le résultat disparaît quand on change d'exercice.
- Phase 9 — L'export Excel (`import-export:exporter`) transmet l'exercice et les filtres site, catégorie, centre de coûts, verrouillage ; la recherche n'est pas transmise car le DTO d'export la refuse (l'info-bulle le précise).
- Phase 9 — Les totaux affichés viennent de `totaux` (toutes les lignes filtrées, pas la somme de la page) ; ils sont donnés sans devise car l'API additionne les montants quelle que soit la devise, et une colonne Devise figure sur chaque ligne.
- Phase 9 — « Verrouiller l'exercice » porte toujours sur tout l'exercice, quels que soient les filtres, et il n'existe pas de déverrouillage : le dialogue (danger) le dit. Après verrouillage, ou après un 409 `EXERCICE_VERROUILLE` au calcul, la page affiche « Cet exercice est verrouillé : aucune ligne ne peut être recalculée. » ; le bouton « Calculer » reste visible, le dialogue montre le message de l'API.
- Phase 9 — Les filtres Site, Catégorie et Centre de coûts sont masqués quand l'utilisateur n'a pas la lecture du référentiel correspondant (`sites:read`, `categories-biens:read`, `centres-couts:read`). La liste des exercices va de l'année courante + 2 à l'année courante − 15.
- Phase 9 — Pas de nouvel onglet sur la fiche bien : l'onglet « Plan d'amortissement » (phase 6) affiche désormais une pastille « Écart » et les montants enregistrés (dotation, cumul, VNC) quand une ligne enregistrée diffère du calcul.
- Phase 9 — Le bloc de routes `inventaires` était en double dans `app.routes.ts` (reste de la phase 8) ; le doublon a été supprimé.
- Phase 9 — Vérifié sur une API simulée (comptes fictifs, aucun accès à la vraie API) : gestionnaire simule (23 lignes, 2 ignorées, tableau resté vide), calcule après confirmation (mêmes totaux : dotation 2 154 333,34 · cumul 4 287 666,68 · VNC 2 175 333,32 ; 23 lignes), recalcule (23 inchangées), verrouille, relance et voit le refus ; ventilations par catégorie et par centre de coûts ; onglet Plan du bien avec la pastille Écart ; auditeur : tableau et totaux, aucun bouton Simuler/Calculer/Verrouiller (seul « Exporter » reste, il a `import-export:exporter`) ; responsable : filtres limités aux référentiels qu'il peut lire. Le passage sur la vraie API reste à faire avec des comptes de test.
- Phase 10 — L'écran `/imports` couvre l'import de biens (`import-export:importer`) : modèle Excel, dépôt `.xlsx`, modes SIMULATION / EXECUTION, cases « Import partiel » et « Générer les codes-barres » (cochée par défaut), lancement, bandeau de résultat (totaux, erreurs, `rapportTronque`) et « Ouvrir ce job » par UUID. Les exports restent sur les écrans Biens, Amortissements, Transferts et Inventaires.
- Phase 10 — Une simulation ne demande aucune confirmation et le bandeau titre « Simulation : aucun bien n’a été créé » (même si le statut est `TERMINE` ou `PARTIEL`). Une exécution passe par un dialogue de confirmation ; en échec le titre dit clairement qu'aucun bien n'a été créé.
- Phase 10 — Un 422 avec `details.jobId` (fichier illisible, colonnes manquantes…) recharge automatiquement le job en `ECHEC` pour afficher le rapport.
- Phase 10 — Le menu « Import / export » reste visible avec `import-export:importer` ou `import-export:exporter` ; la route utilise `anyPermissionGuard`. Un compte qui n'a que l'export voit un message pointant vers les boutons Excel des autres écrans, sans formulaire d'import.
- Phase 10 — L'API ne fournit pas de liste de jobs : seul `GET /import-export/jobs/:id` existe ; pas d'historique paginé sur l'écran.
- Phase 10 — Vérifié sur une API simulée (comptes fictifs, aucun accès à la vraie API) : gestionnaire simule un fichier faux (échec, 0 bien créé), exécute un fichier valide après confirmation (1 bien `INF-DLA-2026-0026` apparaît dans la liste), rouvre le job par UUID ; auditeur voit le message d'export seul, sans bouton ni formulaire. Le passage sur la vraie API reste à faire avec des comptes de test.
- Phase 11 — Le journal (`GET /audit/biens`, `audit:read`) est en lecture seule sur `/admin/audit`. Filtres : bien (recherche si `biens:read`), utilisateur (liste si `users:read`), action, période `du`/`au`. L'API ne renvoie pas le code du bien, seulement `bienId` : la colonne Bien est un lien « Ouvrir la fiche » vers `/biens/:id`. `search` et `sort` ne sont pas envoyés : le service d'audit les ignore et trie par date décroissante.
- Phase 11 — Échap ferme le tiroir (vérifié sur la fiche site). Les dialogues de confirmation passent par `MatDialog` sans `disableClose`, donc Échap les ferme aussi. `prefers-reduced-motion` coupe la transition du tiroir. Les boutons icône restent au minimum à 32×32 px en densité compacte, avec infobulle sur les icônes seules du menu et du mot de passe.
- Phase 11 — L'auditeur (lecture + export) voit le journal, les listes et le bouton « Voir » des référentiels, sans création, modification ni suppression. « Exporter » reste là où `import-export:exporter` est requis. Le menu ne contient plus d'entrée non livrée.
- Phase 11 — Vérifié sur une API simulée (comptes fictifs, aucun accès à la vraie API) : administrateur lit les 3 entrées du journal (y compris un bien d'un autre site) ; gestionnaire limité au site Douala ne voit ni le bien de Yaoundé ni sa sortie ; auditeur n'a aucun bouton d'écriture. Le parcours clavier du login n'a pas été rejoué dans cette passe (le navigateur a refusé une nouvelle saisie d'identifiants). Le passage sur la vraie API reste à faire avec des comptes de test.
