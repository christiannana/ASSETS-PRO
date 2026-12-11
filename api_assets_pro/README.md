# ASSET PRO — API

API REST de gestion et d'inventaire du patrimoine : immobilisations, codes-barres,
transferts, campagnes d'inventaire et amortissements. Elle sert l'application web Angular
et l'application mobile Flutter.

Stack : NestJS 11 (TypeScript strict), TypeORM 0.3, PostgreSQL ≥ 18.

> **État : phases 1 à 9 livrées.** Socle, sécurité, référentiels, biens, transferts,
> campagnes d'inventaire, amortissements, import / export Excel, puis durcissement
> (routes protégées, seed au démarrage Docker, contrôle HTTP du build compilé).

- Comprendre l'API (acteurs, parcours, modules) : [`docs/GUIDE.md`](docs/GUIDE.md)
- Modèle de données et diagramme ER : [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md)
- Rôles et matrice des permissions : [`docs/ROLES_PERMISSIONS.md`](docs/ROLES_PERMISSIONS.md)
- Hypothèses et écarts par rapport à la spécification : [`docs/ASSUMPTIONS.md`](docs/ASSUMPTIONS.md)

## Prérequis

- Node.js ≥ 20 (développé avec Node 24) et npm
- PostgreSQL ≥ 18 (`uuidv7()` natif, et `NULLS NOT DISTINCT`), **ou** Docker et Docker Compose
- L'utilisateur PostgreSQL doit pouvoir exécuter `CREATE EXTENSION pg_trgm`. C'est le cas
  d'un superutilisateur, du propriétaire de la base sur PostgreSQL ≥ 13 (`pg_trgm` est une
  extension « trusted »), et de l'image Docker officielle.

## Démarrage avec Docker

```bash
cp .env.example .env
# Renseigner au minimum DB_PASSWORD (non vide), JWT_ACCESS_SECRET et JWT_REFRESH_SECRET
docker compose up -d --build
curl http://localhost:3000/api/health
```

`docker compose` lance trois services :

| Service    | Rôle                                                                                                                                                                                                                                                                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `postgres` | PostgreSQL 18 avec un volume persistant `postgres-data` monté sur `/var/lib/postgresql` et un healthcheck `pg_isready`. Le port est exposé en local sur `127.0.0.1:5433`, modifiable par `POSTGRES_EXPOSED_PORT`. Un volume créé avec PostgreSQL 17 n'est pas réutilisable : `docker compose down -v` avant la première montée en version 18. |
| `migrate`  | Une fois PostgreSQL prêt : migrations en attente, puis seed idempotent (permissions, rôles, administrateur, paramètres), puis arrêt. La première fois, `ADMIN_INITIAL_PASSWORD` doit être renseigné.                                                                                                                                         |
| `api`      | Démarre seulement après la réussite de `migrate`. Port `3000`, modifiable par `API_EXPOSED_PORT`. Les documents sont stockés dans le volume `api-storage`.                                                                                                                                                                                    |

Les identifiants de base et les secrets sont lus dans `.env`. Aucun secret n'est écrit
dans `docker-compose.yml`. Dans les conteneurs, `DB_HOST` et `DB_PORT` sont forcés vers le
service `postgres`.

Commandes utiles :

```bash
docker compose logs -f api            # journaux JSON de l'API
docker compose run --rm migrate       # migrations en attente, puis seed
docker compose down                   # arrêter (les données sont conservées)
docker compose down -v                # arrêter ET supprimer les volumes (données perdues)
```

## Démarrage sans Docker

```bash
npm ci
cp .env.example .env      # puis adapter DB_*, JWT_* (voir ci-dessous)
createdb asset_pro        # ou via psql : CREATE DATABASE asset_pro;
npm run migration:run
npm run seed              # permissions, rôles, administrateur initial, paramètres
npm run seed:demo         # jeu de démonstration (refusé si NODE_ENV=production)
npm run start:dev         # http://localhost:3000/api/health
```

Pour générer un secret JWT :

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## Variables d'environnement

Toutes les variables sont documentées dans [`.env.example`](.env.example). Elles sont
validées au démarrage (Joi), et l'API refuse de démarrer si la configuration est invalide.

| Variable                                                              | Défaut                                 | Description                                                                                                                                                                |
| --------------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                            | `development`                          | `development`, `production` ou `test`                                                                                                                                      |
| `PORT`                                                                | `3000`                                 | Port HTTP                                                                                                                                                                  |
| `TRUST_PROXY`                                                         | `false`                                | `true` derrière un reverse proxy, pour obtenir l'IP client réelle                                                                                                          |
| `LOG_LEVEL`                                                           | `info`                                 | `fatal`, `error`, `warn`, `info`, `debug`, `trace` ou `silent`                                                                                                             |
| `LOG_PRETTY`                                                          | `false`                                | Sortie lisible en développement (`pino-pretty`, dépendance de développement)                                                                                               |
| `DB_HOST` / `DB_PORT`                                                 | — / `5432`                             | Serveur PostgreSQL                                                                                                                                                         |
| `DB_USERNAME` / `DB_PASSWORD` / `DB_NAME`                             | —                                      | Identifiants et base                                                                                                                                                       |
| `DB_SSL`                                                              | `false`                                | Connexion TLS avec vérification du certificat                                                                                                                              |
| `DB_LOGGING`                                                          | `false`                                | Journalise toutes les requêtes SQL                                                                                                                                         |
| `DB_POOL_MAX`                                                         | `10`                                   | Taille maximale du pool de connexions                                                                                                                                      |
| `DB_MIGRATIONS_RUN`                                                   | `false`                                | Exécute les migrations au démarrage de l'API (inutile avec Docker, où le service `migrate` s'en charge)                                                                    |
| `CORS_ORIGINS`                                                        | _(vide)_                               | Origines autorisées, séparées par des virgules                                                                                                                             |
| `THROTTLE_TTL_SECONDS` / `THROTTLE_LIMIT`                             | `60` / `120`                           | Limitation de débit globale (requêtes par fenêtre et par client)                                                                                                           |
| `THROTTLE_AUTH_LIMIT`                                                 | `10`                                   | Limite plus stricte pour `/auth/*` (par route et par IP, sauf `/auth/me`)                                                                                                  |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`                            | —                                      | **Obligatoires**, 32 caractères minimum, différents                                                                                                                        |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN`                    | `15m` / `7d`                           | Durées de vie des jetons                                                                                                                                                   |
| `PASSWORD_RESET_TOKEN_TTL_MINUTES`                                    | `60`                                   | Validité du lien de réinitialisation                                                                                                                                       |
| `STORAGE_DRIVER`                                                      | `local`                                | Pilote de stockage (`local` aujourd'hui)                                                                                                                                   |
| `STORAGE_DIR`                                                         | `./storage`                            | Dossier des fichiers. `STORAGE_LOCAL_PATH` reste lu si `STORAGE_DIR` est vide                                                                                              |
| `FIREBASE_STORAGE_BUCKET`                                             | _(vide)_                               | Bucket Cloud Storage des photos. Sans cette valeur, une photo envoyée est refusée (503)                                                                                   |
| `FIREBASE_SERVICE_ACCOUNT_PATH`                                       | _(vide)_                               | Chemin du JSON du compte de service (hors dépôt, par exemple `./secrets/firebase-service-account.json`)                                                                   |
| `MAIL_DRIVER`                                                         | `log`                                  | `log` (e-mail écrit dans les journaux) ou `smtp`                                                                                                                           |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | —                                      | Serveur SMTP ; `SMTP_HOST` est obligatoire si `MAIL_DRIVER=smtp`                                                                                                           |
| `MAIL_FROM`                                                           | `ASSET PRO <no-reply@asset-pro.local>` | Expéditeur                                                                                                                                                                 |
| `FRONTEND_RESET_PASSWORD_URL`                                         | —                                      | Page Angular de réinitialisation                                                                                                                                           |
| `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD`                              | —                                      | Compte administrateur initial créé par le seed. Le mot de passe doit respecter la politique ; il n'a aucune valeur par défaut et devra être changé à la première connexion |

Les réglages métier (devise par défaut, prorata, coefficients dégressifs, taille maximale
d'upload, durée de verrouillage…) ne sont pas des variables d'environnement : ils sont
stockés dans la table `parametres`.

## Migrations

Le schéma n'est **jamais** synchronisé automatiquement (`synchronize: false`) : toute
évolution passe par une migration.

| Commande                                                                 | Effet                                                                 |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `npm run migration:run`                                                  | Applique les migrations en attente                                    |
| `npm run migration:revert`                                               | Annule la dernière migration                                          |
| `npm run migration:show`                                                 | Liste les migrations et leur état                                     |
| `npm run migration:generate -- src/database/migrations/NomDeLaMigration` | Génère une migration à partir de l'écart entre les entités et la base |
| `npm run migration:create -- src/database/migrations/NomDeLaMigration`   | Crée une migration vide                                               |
| `npm run migration:check`                                                | Échoue si les entités et la base divergent (à lancer en CI)           |
| `npm run migration:run:prod`                                             | Applique les migrations depuis le code compilé (`dist/`)              |

Pour cibler un autre fichier d'environnement, utiliser `DOTENV_PATH`, par exemple
`DOTENV_PATH=.env.test npm run migration:run`. Les objets que TypeORM ne génère pas (index
partiels, trigger d'audit…) doivent être ajoutés à la main ; la procédure est décrite dans
[`docs/DATA_MODEL.md`](docs/DATA_MODEL.md#6-faire-évoluer-le-schéma).

## Seed

`npm run seed` (ou `npm run seed:prod` depuis `dist/`) est idempotent ; il peut être rejoué
sans créer de doublon. Il :

- crée les 102 permissions du catalogue et les 5 rôles système (ADMIN,
  GESTIONNAIRE_PATRIMOINE, RESPONSABLE_SERVICE, AGENT_INVENTAIRE, AUDITEUR) avec la
  matrice de [`docs/ROLES_PERMISSIONS.md`](docs/ROLES_PERMISSIONS.md) ;
- crée le compte `ADMIN_EMAIL` avec `ADMIN_INITIAL_PASSWORD`, à changer à la première
  connexion ;
- crée les paramètres par défaut (`devise_defaut`, `amortissement_prorata`,
  `coefficients_degressifs`, `taille_max_upload_mo`, `duree_verrouillage_connexion_min`).

Lors d'un nouveau passage, il ne réécrit ni le mot de passe de l'administrateur, ni les
valeurs de paramètres, ni les permissions retirées d'un rôle par un administrateur. Avec
Docker, `docker compose up` exécute déjà ce seed. Pour le relancer seul :
`docker compose run --rm migrate node dist/database/seeds/run-seed.js`.

`npm run seed:demo` ajoute un jeu de démonstration idempotent (2 sites, localisations,
zones, emplacements, 4 services dont un sous-service, 2 centres de coûts, 2 fournisseurs,
4 familles, leurs catégories et 12 biens `DEMO-0001` à `DEMO-0012` avec un code-barres).
Il est refusé lorsque `NODE_ENV=production`, sauf si la commande est relancée avec
`--allow-production`. Ces biens sont insérés directement, sans ligne d'audit : le script
n'a pas d'utilisateur authentifié.

Le seed ne retire jamais une permission déjà accordée. À partir de la phase 4, toute
évolution de la matrice des **rôles système** passe par une migration de données qui
**ajoute** seulement des droits (`ON CONFLICT DO NOTHING`). `SyncSystemRolesMatrix`
aligne une base déjà installée sur la matrice courante. Le seed reste celui des
installations neuves.

Après une modification du catalogue ou de la matrice, régénérer la documentation avec
`npm run docs:roles` (un test unitaire vérifie qu'elle est à jour) et ajouter une
migration du même genre si des rôles système existent déjà.

## Qualité et tests

```bash
npm run lint        # ESLint (règles typées strictes) + Prettier
npm run typecheck   # tsc --noEmit
npm test            # tests unitaires
npm run test:cov    # couverture
npm run test:e2e    # tests e2e (base PostgreSQL de test requise)
npm run check:security   # scénario HTTP sur le build compilé, base *_test
```

Les tests e2e lisent `.env.test` (modèle : [`.env.test.example`](.env.test.example)). La
base de test doit avoir un nom terminé par `_test` ; elle est créée si besoin. Les suites
sont les suivantes :

- `test/health.e2e-spec.ts` : sonde de santé, format des erreurs, en-têtes de sécurité,
  CORS, identifiant de requête.
- `test/migrations.e2e-spec.ts` : sur une base vide, enchaîne run → vérifications
  (35 tables, index partiels, CHECK, FK différées, trigger d'audit, colonnes alignées)
  → revert puis nouveau run.
- `test/auth.e2e-spec.ts` : connexion, rotation et réutilisation des refresh tokens,
  déconnexion, verrouillage, mot de passe oublié, changement obligatoire, compte désactivé.
- `test/users-roles.e2e-spec.ts` : CRUD des utilisateurs et des rôles, garde-fous, 403
  selon le rôle.
- `test/seed.e2e-spec.ts` : idempotence et préservation des modifications.
- `test/auth-throttle.e2e-spec.ts` : limitation de débit stricte sur `/auth/*`.
- `test/assets.e2e-spec.ts` et `test/assets-operations.e2e-spec.ts` : biens, codes-barres,
  documents, audit, concurrence et périmètre.
- `test/referentials.e2e-spec.ts` : CRUD des référentiels, périmètre par site, arborescence,
  paramètres, jeu de démonstration.
- `test/transfers.e2e-spec.ts` : circuit complet d'un transfert, audit, périmètre, droits.
- `test/campaigns.e2e-spec.ts` : démarrage, scans, écarts, clôture.
- `test/depreciation.e2e-spec.ts` : simulation, calcul, plan, verrouillage.
- `test/import-export.e2e-spec.ts` : import en simulation puis en exécution, exports.

`npm run check:security` (`scripts/security-smoke.ts`) démarre `dist/main.js` contre la base
de test, avec trois comptes temporaires (gestionnaire, auditeur, agent) qu'il supprime ensuite.
Il refuse toute base dont le nom ne finit pas par `_test`. Il vérifie les en-têtes de sécurité,
le refus des appels anonymes, le CORS, les 403 par rôle, la rotation des refresh tokens, et
l'absence de mot de passe, de condensat et de chemin dans les réponses et le journal.

`npm run test:cov` refuse de passer si la couverture des règles métier pures
(`src/common/assets`, `campaigns`, `depreciation`, `transfers`) descend sous 70 %
(instructions, branches, fonctions et lignes). Les services Nest, eux, sont exercés par
les tests e2e.
Un test unitaire parcourt tous les contrôleurs : seules la sonde de santé et cinq routes
`/auth` sont publiques ; `/auth/me` et `/auth/change-password` exigent un jeton sans permission
de ressource ; chaque autre route déclare au moins une permission du catalogue.

Les suites vident uniquement les tables de sécurité (jamais `journal_audit_biens`) et
génèrent leurs mots de passe à l'exécution.

Le script `scripts/verify-schema.sql` refait ces contrôles à la main :
`psql -d asset_pro -f scripts/verify-schema.sql`.

## Points d'entrée HTTP

| Méthode | Route         | Description                                                                                                                                         |
| ------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/api/health` | État de l'API et de la base de données : 200 si tout va bien, 503 si la base est injoignable. Hors préfixe et non soumise à la limitation de débit. |

Les autres routes sont servies sous `/api/v1` et exigent un en-tête
`Authorization: Bearer <accessToken>`, sauf mention « publique ».

| Méthode                     | Route                                                 | Permission                           | Description                                                                                                       |
| --------------------------- | ----------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `POST`                      | `/auth/login`                                         | publique                             | `{ email, motDePasse }` → `{ accessToken, refreshToken, tokenType, expiresIn, refreshExpiresIn, doitChangerMdp }` |
| `POST`                      | `/auth/refresh`                                       | publique                             | `{ refreshToken }` → nouvelle paire ; l'ancien refresh token est révoqué                                          |
| `POST`                      | `/auth/logout`                                        | publique                             | `{ refreshToken }` → 204 ; révoque ce refresh token                                                               |
| `GET`                       | `/auth/me`                                            | connecté                             | Utilisateur, rôles, permissions et sites accessibles                                                              |
| `POST`                      | `/auth/change-password`                               | connecté                             | `{ ancienMotDePasse, nouveauMotDePasse }` ; ferme les autres sessions                                             |
| `POST`                      | `/auth/forgot-password`                               | publique                             | `{ email }` → réponse identique que le compte existe ou non                                                       |
| `POST`                      | `/auth/reset-password`                                | publique                             | `{ token, nouveauMotDePasse }` ; ferme toutes les sessions                                                        |
| `GET`                       | `/users`                                              | `users:read`                         | Liste paginée ; filtres `search`, `serviceId`, `roleId`, `siteId`, `actif`, `inclureSupprimes`                    |
| `GET`                       | `/users/:id`                                          | `users:read`                         | Détail, avec rôles et sites                                                                                       |
| `POST`                      | `/users`                                              | `users:create`                       | Création avec mot de passe initial, `roleIds` et `siteIds`                                                        |
| `PATCH`                     | `/users/:id`                                          | `users:update`                       | Modification (hors mot de passe)                                                                                  |
| `DELETE`                    | `/users/:id`                                          | `users:delete`                       | Suppression logique ; ferme les sessions                                                                          |
| `POST`                      | `/users/:id/restore`                                  | `users:restore`                      | Restauration                                                                                                      |
| `POST`                      | `/users/:id/activer`, `/desactiver`, `/deverrouiller` | `users:update`                       | Activation, désactivation (ferme les sessions), levée du verrouillage                                             |
| `PUT`                       | `/users/:id/roles`, `/users/:id/sites`                | `users:update`                       | Remplacement des rôles ou des sites                                                                               |
| `GET`                       | `/roles`, `/roles/:id`                                | `roles:read`                         | Liste paginée ; détail avec permissions                                                                           |
| `POST` / `PATCH` / `DELETE` | `/roles`, `/roles/:id`                                | `roles:create` / `update` / `delete` | CRUD (code immuable ; rôles système non supprimables)                                                             |
| `POST`                      | `/roles/:id/restore`                                  | `roles:restore`                      | Restauration                                                                                                      |
| `PUT`                       | `/roles/:id/permissions`                              | `roles:update`                       | Remplacement des permissions (sauf ADMIN)                                                                         |
| `GET`                       | `/permissions`                                        | `permissions:read`                   | Catalogue des permissions                                                                                         |

### Référentiels

Chaque liste accepte `page`, `limit`, `sort` et `search`. Les lieux sont filtrés par le
périmètre de l'utilisateur (`users_sites` ; un administrateur voit tout). Un élément hors
périmètre répond 404.

```bash
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/v1/sites
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"code\":\"DLA01\",\"nom\":\"Douala\"}" http://localhost:3000/api/v1/sites
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/v1/sites/$SITE_ID/arborescence
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"code\":\"BAT01\",\"nom\":\"Bâtiment principal\",\"siteId\":\"$SITE_ID\"}" \
  http://localhost:3000/api/v1/localisations
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"code\":\"ZN01\",\"nom\":\"Accueil\",\"localisationId\":\"$LOC_ID\"}" \
  http://localhost:3000/api/v1/zones
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"code\":\"BUR01\",\"nom\":\"Bureau 1\",\"zoneId\":\"$ZONE_ID\",\"type\":\"BUREAU\"}" \
  http://localhost:3000/api/v1/emplacements
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"code\":\"DIR\",\"nom\":\"Direction générale\"}" http://localhost:3000/api/v1/services
curl -s -X PUT -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"centres\":[{\"centreCoutId\":\"$CC_ID\",\"principal\":true}]}" \
  http://localhost:3000/api/v1/services/$SERVICE_ID/centres-couts
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"code\":\"CCADM\",\"libelle\":\"Administration\"}" \
  http://localhost:3000/api/v1/centres-couts
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"code\":\"DELL\",\"raisonSociale\":\"Dell Technologies\",\"email\":\"contact@dell.example\"}" \
  http://localhost:3000/api/v1/fournisseurs
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"code\":\"INFO\",\"libelle\":\"Informatique\",\"nature\":\"MATERIEL_INFORMATIQUE\"}" \
  http://localhost:3000/api/v1/familles-biens
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"code\":\"INF\",\"libelle\":\"Ordinateurs\",\"familleId\":\"$FAMILLE_ID\",\"prefixeCode\":\"INF\",\"dureeAmortissementDefautMois\":36,\"tauxDefaut\":33.3333}" \
  http://localhost:3000/api/v1/categories-biens
curl -s -X PUT -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"valeur\":\"XAF\"}" http://localhost:3000/api/v1/parametres/devise_defaut
```

| Méthode                    | Route                             | Permission                         | Description                                                   |
| -------------------------- | --------------------------------- | ---------------------------------- | ------------------------------------------------------------- |
| `GET` / `POST`             | `/sites`                          | `sites:read` / `sites:create`      | Liste paginée (`actif`) et création                           |
| `GET` / `PATCH` / `DELETE` | `/sites/:id`                      | `sites:read` / `update` / `delete` | Détail, modification, suppression logique                     |
| `POST`                     | `/sites/:id/restore`              | `sites:restore`                    | Restauration                                                  |
| `GET`                      | `/sites/:id/arborescence`         | `sites:read`                       | Site → localisations → zones → emplacements                   |
| `GET` / `POST`             | `/localisations`                  | `localisations:read` / `create`    | Filtre `siteId`                                               |
| `GET` / `POST`             | `/zones`                          | `zones:read` / `create`            | Filtres `localisationId`, `siteId`                            |
| `GET` / `POST`             | `/emplacements`                   | `emplacements:read` / `create`     | Filtres `zoneId`, `localisationId`, `siteId`, `type`          |
| `GET` / `POST`             | `/services`                       | `services:read` / `create`         | Hiérarchie `parentId`, filtres `siteId`, `parentId`, `actif`  |
| `PUT`                      | `/services/:id/centres-couts`     | `services:update`                  | Remplace les centres de coûts (un seul principal)             |
| `GET` / `POST`             | `/centres-couts`                  | `centres-couts:read` / `create`    | Filtre `actif`                                                |
| `GET` / `POST`             | `/fournisseurs`                   | `fournisseurs:read` / `create`     | Filtre `actif`                                                |
| `GET` / `POST`             | `/familles-biens`                 | `familles-biens:read` / `create`   | Filtre `nature`                                               |
| `GET` / `POST`             | `/categories-biens`               | `categories-biens:read` / `create` | Filtres `familleId`, `amortissable`                           |
| `GET`                      | `/parametres`, `/parametres/:cle` | `parametres:read`                  | Liste et détail                                               |
| `PUT`                      | `/parametres/:cle`                | `parametres:update`                | Modification de la valeur (pas de création ni de suppression) |

Les ressources ci-dessus ont aussi `PATCH /:id`, `DELETE /:id` et `POST /:id/restore`,
avec les permissions `update`, `delete` et `restore` de la ressource. `parametres` n'a
pas ces opérations.

Tant que `doitChangerMdp` vaut `true`, seules `/auth/me`, `/auth/change-password` et
`/auth/logout` sont accessibles (403 `CHANGEMENT_MOT_DE_PASSE_REQUIS`). Le mot de passe doit
comporter au moins 10 caractères, dont une majuscule, une minuscule, un chiffre et un
symbole. Après 5 échecs de connexion, le compte est verrouillé
`duree_verrouillage_connexion_min` minutes (15 par défaut).

Les erreurs suivent un format uniforme :

```json
{
  "statusCode": 404,
  "error": "Ressource introuvable",
  "message": "Route introuvable : GET /api/v1/inconnue",
  "path": "/api/v1/inconnue",
  "timestamp": "2026-11-25T10:00:00.000Z",
  "requestId": "6f0c1c1e-3b0a-4c1e-9d7a-2f4b8c9e0a11"
}
```

### Biens, codes-barres, documents et audit

L'emplacement est obligatoire à la création. Le code `PREFIXE-SITE-ANNEE-SEQUENCE` et,
par défaut, le code-barres CODE128 sont créés dans la même transaction que l'audit.
`PATCH`, `/sortie` et `/annuler-sortie` exigent `version`.

```bash
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"designation\":\"Portable\",\"categorieId\":\"$CATEGORIE_ID\",\"emplacementId\":\"$EMPLACEMENT_ID\",\"dateAcquisition\":\"2026-01-15\",\"valeurAcquisition\":850000}" \
  http://localhost:3000/api/v1/biens
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/v1/biens/scan/INF-DLA01-2026-00001
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/v1/biens?search=portable&sort=codeBien:asc"
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/v1/biens/statistiques
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/v1/biens/$BIEN_ID/historique
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"remplacer\":true}" \
  http://localhost:3000/api/v1/biens/$BIEN_ID/code-barre
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/v1/codes-barres/$CODE_BARRE_ID/image?format=png"
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"bienIds\":[\"$BIEN_ID\"]}" \
  http://localhost:3000/api/v1/codes-barres/generer-lot
curl -s -H "Authorization: Bearer $TOKEN" \
  -F "fichier=@facture.pdf;type=application/pdf" \
  -F "typeDocument=FACTURE" \
  -F "description=Facture d'achat" \
  http://localhost:3000/api/v1/biens/$BIEN_ID/documents
curl -s -H "Authorization: Bearer $TOKEN" -OJ \
  http://localhost:3000/api/v1/documents/$DOCUMENT_ID/download
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/v1/audit/biens?bienId=$BIEN_ID"
```

| Méthode                    | Route                              | Permission                            | Description                                                                                                      |
| -------------------------- | ---------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `GET` / `POST`             | `/biens`                           | `biens:read` / `biens:create`         | Liste allégée et création                                                                                        |
| `GET`                      | `/biens/statistiques`              | `biens:read`                          | Totaux, répartition, valeurs par devise                                                                          |
| `GET`                      | `/biens/scan/:valeurCodeBarre`     | `biens:read`                          | Recherche par code-barres actif, puis par code bien                                                              |
| `GET` / `PATCH` / `DELETE` | `/biens/:id`                       | `biens:read` / `update` / `delete`    | Détail, correction, suppression logique                                                                          |
| `POST`                     | `/biens/:id/restore`               | `biens:restore`                       | Restauration                                                                                                     |
| `POST`                     | `/biens/:id/sortie`                | `biens:sortie`                        | Cession, rebut, perte ou vol                                                                                     |
| `POST`                     | `/biens/:id/annuler-sortie`        | `biens:annuler-sortie`                | Réservé à `ADMIN` : retour en stock                                                                              |
| `GET`                      | `/biens/:id/historique`            | `biens:read`                          | Journal du bien                                                                                                  |
| `GET` / `POST`             | `/biens/:id/documents`             | `documents:read` / `documents:create` | Pièces jointes                                                                                                   |
| `DELETE`                   | `/biens/:id/documents/:documentId` | `documents:delete`                    | Retire le lien                                                                                                   |
| `POST`                     | `/biens/:id/code-barre`            | `codes-barres:create`                 | Émet ou remplace le code actif                                                                                   |
| `POST`                     | `/codes-barres/generer-lot`        | `codes-barres:create`                 | Au plus 1 000 biens sans code actif                                                                              |
| `GET`                      | `/codes-barres/:id/image`          | `codes-barres:read`                   | PNG ou SVG, cache privé                                                                                          |
| `GET`                      | `/documents/:id/download`          | `documents:read`                      | Flux, si un bien lié est dans le périmètre, ou si un transfert lié est visible (alors `transferts:read` en plus) |
| `GET`                      | `/audit/biens`                     | `audit:read`                          | Journal filtré par le périmètre                                                                                  |

Les listes paginées renvoient
`{ "data": [...], "meta": { "total", "page", "limit", "totalPages" } }`, avec les
paramètres `page`, `limit` (100 au maximum), `sort=champ:asc,autre:desc` et `search`.

### Transferts

Un transfert déplace, réaffecte ou fait rentrer au dépôt 1 à 500 biens, après validation.
Il est référencé `TRF-{ANNÉE}-{5 chiffres}` (séquence `TRF-{ANNÉE}`, attribuée dans la
transaction de création). `version` est obligatoire sur `PATCH` et sur chaque action
(409 `CONFLIT_VERSION` si elle est périmée). Les biens ne sont modifiés qu'à
`/executer`, en une seule transaction qui écrit une ligne d'audit `TRANSFERT` par bien.

```bash
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"type\":\"TRANSFERT\",\"motif\":\"Réorganisation\",\"emplacementDestinationId\":\"$EMPLACEMENT_ID\",\"serviceDestinationId\":\"$SERVICE_ID\",\"lignes\":[{\"bienId\":\"$BIEN_ID\"}]}" \
  http://localhost:3000/api/v1/transferts
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"version\":1,\"motif\":\"Réorganisation du plateau\"}" \
  http://localhost:3000/api/v1/transferts/$TRANSFERT_ID
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"version\":2}" http://localhost:3000/api/v1/transferts/$TRANSFERT_ID/soumettre
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"version\":3,\"commentaire\":\"Accord\"}" \
  http://localhost:3000/api/v1/transferts/$TRANSFERT_ID/valider
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"version\":3,\"motif\":\"Budget indisponible\"}" \
  http://localhost:3000/api/v1/transferts/$TRANSFERT_ID/rejeter
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"version\":4}" http://localhost:3000/api/v1/transferts/$TRANSFERT_ID/executer
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/v1/transferts?statut=SOUMIS,VALIDE&bienId=$BIEN_ID&sort=reference:asc"
curl -s -H "Authorization: Bearer $TOKEN" \
  -F "fichier=@bon-de-transfert.pdf;type=application/pdf" -F "typeDocument=AUTRE" \
  http://localhost:3000/api/v1/transferts/$TRANSFERT_ID/documents
```

| Méthode         | Route                                   | Permission                                                | Description                                                        |
| --------------- | --------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------ |
| `GET` / `POST`  | `/transferts`                           | `transferts:read` / `transferts:create`                   | Liste paginée et création (brouillon)                              |
| `GET` / `PATCH` | `/transferts/:id`                       | `transferts:read` / `transferts:update`                   | Détail avec lignes et pièces ; modification d'un brouillon         |
| `DELETE`        | `/transferts/:id`                       | `transferts:delete`                                       | Suppression logique (brouillon, rejeté ou annulé), 204             |
| `POST`          | `/transferts/:id/restore`               | `transferts:restore`                                      | Restauration (409 `DEJA_ACTIF`, `BIEN_INDISPONIBLE`)               |
| `POST`          | `/transferts/:id/soumettre`             | `transferts:soumettre`                                    | BROUILLON → SOUMIS ; verrouille les biens et fige l'état de départ |
| `POST`          | `/transferts/:id/valider`               | `transferts:valider`                                      | SOUMIS → VALIDE ; `commentaire` facultatif                         |
| `POST`          | `/transferts/:id/rejeter`               | `transferts:rejeter`                                      | SOUMIS → REJETE ; `motif` obligatoire                              |
| `POST`          | `/transferts/:id/annuler`               | `transferts:annuler`                                      | BROUILLON, SOUMIS ou VALIDE → ANNULE ; `motif` facultatif          |
| `POST`          | `/transferts/:id/executer`              | `transferts:executer`                                     | VALIDE → EXECUTE ; applique le transfert aux biens                 |
| `GET` / `POST`  | `/transferts/:id/documents`             | `transferts:read` + `documents:read` / `documents:create` | Pièces jointes (`multipart`, champ `fichier`)                      |
| `DELETE`        | `/transferts/:id/documents/:documentId` | `transferts:read` + `documents:delete`                    | Retire le lien, 204                                                |

Filtres de la liste : `statut` (plusieurs valeurs, séparées par des virgules), `type`,
`serviceId` (source ou destination), `serviceSourceId`, `serviceDestinationId`, `siteId`,
`demandeurId`, `bienId`, `du` / `au` (date de la demande), `search` (référence, motif).
Tris : `reference`, `dateDemande` (défaut, décroissant), `statut`, `createdAt`.

**Effets selon le type.** Une destination vide laisse la valeur du bien inchangée.

| Type          | Destination exigée                                              | Effet sur le bien                                                                           |
| ------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `TRANSFERT`   | `emplacementDestinationId`                                      | Emplacement ; service si `serviceDestinationId` ; responsable si `responsableDestinationId` |
| `AFFECTATION` | `responsableDestinationId`                                      | Responsable ; emplacement et service si fournis                                             |
| `RETOUR`      | `emplacementDestinationId` de type `ENTREPOT`, sans responsable | Emplacement ; le responsable du bien devient vide                                           |

Si aucun bien ne change, la création est refusée (422 `TRANSFERT_SANS_EFFET`).

**Circuit.** `BROUILLON → SOUMIS → VALIDE | REJETE`, puis `VALIDE → EXECUTE`. L'annulation
est possible depuis BROUILLON, SOUMIS et VALIDE. Toute autre transition répond 409
`TRANSITION_INVALIDE`. Le demandeur ne peut ni valider ni rejeter sa demande (403
`AUTO_VALIDATION_INTERDITE`). Un bien ne figure que dans un transfert SOUMIS ou VALIDE à la
fois (409 `BIEN_DANS_TRANSFERT_ACTIF`). À l'exécution, un bien modifié depuis la demande
(409 `BIEN_MODIFIE_DEPUIS_LA_DEMANDE`) ou sorti du parc (409 `BIEN_SORTI`) bloque tout le
transfert : rien n'est appliqué. Une campagne d'inventaire `EN_COURS` sur le périmètre d'un
bien déplacé produit un avertissement dans les journaux, sans bloquer.

**Droits par rôle.**

| Rôle                               | Droits sur `/transferts`                                                          |
| ---------------------------------- | --------------------------------------------------------------------------------- |
| `ADMIN`, `GESTIONNAIRE_PATRIMOINE` | Tous, y compris `executer`, `delete` et `restore`                                 |
| `RESPONSABLE_SERVICE`              | Lire, créer, modifier, soumettre, valider, rejeter, annuler ; joindre un document |
| `AUDITEUR`                         | Lecture seule                                                                     |
| `AGENT_INVENTAIRE`                 | Aucun (403)                                                                       |

**Périmètre.** Un transfert est visible si le site de l'emplacement de destination, ou celui
de l'emplacement source d'une ligne, appartient aux sites de l'utilisateur (un administrateur
voit tout) ; sinon 404. Créer, modifier et soumettre exigent que les biens et la destination
soient dans le périmètre. L'exécution ne vérifie que l'existence de la destination.

### Campagnes d'inventaire

Une campagne recense les biens d'un périmètre (sites, localisations, zones), fait scanner
les codes-barres par des agents, compare le constat à l'enregistrement, puis applique les
écarts validés. Elle est référencée `INV-{ANNÉE}-{3 chiffres}` (séquence `INV-{ANNÉE}`,
attribuée dans la transaction de création). `version` est obligatoire sur `PATCH` et sur
chaque action (409 `CONFLIT_VERSION` si elle est périmée). Les biens ne sont modifiés qu'à
`/ecarts/appliquer`, en une seule transaction qui écrit une ligne d'audit `INVENTAIRE` par
bien modifié ; l'historique du bien (`GET /biens/:id/historique`) porte alors
`campagne: { id, code }`. L'export Excel du rapport est `GET /:id/rapport` (section Import /
Export).

```bash
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"libelle\":\"Inventaire annuel\",\"dateDebut\":\"2026-12-01\",\"dateFin\":\"2026-12-31\",\"responsableId\":\"$USER_ID\",\"perimetres\":[{\"siteId\":\"$SITE_ID\",\"localisationId\":\"$LOCALISATION_ID\",\"zoneId\":\"$ZONE_ID\"}],\"agents\":[{\"userId\":\"$AGENT_ID\",\"zoneId\":\"$ZONE_ID\",\"roleCampagne\":\"AGENT\"}]}" \
  http://localhost:3000/api/v1/campagnes-inventaire
curl -s -X PUT -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"agents\":[{\"userId\":\"$AGENT_ID\",\"roleCampagne\":\"SUPERVISEUR\"}]}" \
  http://localhost:3000/api/v1/campagnes-inventaire/$CAMPAGNE_ID/agents
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"version\":1}" http://localhost:3000/api/v1/campagnes-inventaire/$CAMPAGNE_ID/demarrer
curl -s -H "Authorization: Bearer $AGENT_TOKEN" \
  -F "codeBarre=$CODE_BIEN" -F "emplacementConstateId=$EMPLACEMENT_ID" -F "etatConstate=BON" \
  -F "photo=@preuve.jpg;type=image/jpeg" \
  http://localhost:3000/api/v1/campagnes-inventaire/$CAMPAGNE_ID/scans
curl -s -H "Authorization: Bearer $AGENT_TOKEN" -H "Content-Type: application/json" \
  -d "{\"scans\":[{\"codeBarre\":\"$CODE_BIEN\",\"emplacementConstateId\":\"$EMPLACEMENT_ID\"}]}" \
  http://localhost:3000/api/v1/campagnes-inventaire/$CAMPAGNE_ID/scans/lot
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/v1/campagnes-inventaire/$CAMPAGNE_ID/avancement"
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/v1/campagnes-inventaire/$CAMPAGNE_ID/ecarts?statut=DEPLACE,NON_TROUVE"
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"version\":2,\"forcer\":true}" \
  http://localhost:3000/api/v1/campagnes-inventaire/$CAMPAGNE_ID/cloturer
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"commentaire\":\"Constat confirmé\"}" \
  http://localhost:3000/api/v1/campagnes-inventaire/$CAMPAGNE_ID/ecarts/$LIGNE_ID/valider
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{}" http://localhost:3000/api/v1/campagnes-inventaire/$CAMPAGNE_ID/ecarts/appliquer
```

| Méthode         | Route                                               | Permission                                                | Description                                                                        |
| --------------- | --------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `GET` / `POST`  | `/campagnes-inventaire`                             | `campagnes-inventaire:read` / `create`                    | Liste paginée et création (PLANIFIEE) avec périmètres et agents facultatifs        |
| `GET` / `PATCH` | `/campagnes-inventaire/:id`                         | `campagnes-inventaire:read` / `update`                    | Détail (périmètres, agents, pièces, compteurs) ; modification de l'en-tête         |
| `DELETE`        | `/campagnes-inventaire/:id`                         | `campagnes-inventaire:delete`                             | Suppression logique (PLANIFIEE ou ANNULEE), 204                                    |
| `POST`          | `/campagnes-inventaire/:id/restore`                 | `campagnes-inventaire:restore`                            | Restauration (409 `DEJA_ACTIF`)                                                    |
| `PUT`           | `/campagnes-inventaire/:id/perimetres`              | `campagnes-inventaire:update`                             | Remplace les périmètres (PLANIFIEE uniquement)                                     |
| `PUT`           | `/campagnes-inventaire/:id/agents`                  | `campagnes-inventaire:update`                             | Remplace les agents (PLANIFIEE ou EN_COURS)                                        |
| `POST`          | `/campagnes-inventaire/:id/demarrer`                | `campagnes-inventaire:demarrer`                           | PLANIFIEE → EN_COURS ; génère les lignes en une requête                            |
| `POST`          | `/campagnes-inventaire/:id/cloturer`                | `campagnes-inventaire:cloturer`                           | EN_COURS → CLOTUREE ; `forcer` exige `campagnes-inventaire:forcer-cloture`         |
| `POST`          | `/campagnes-inventaire/:id/annuler`                 | `campagnes-inventaire:update`                             | PLANIFIEE ou EN_COURS → ANNULEE ; `motif` facultatif                               |
| `POST`          | `/campagnes-inventaire/:id/scans`                   | `campagnes-inventaire:scanner`                            | Un scan (JSON, ou `multipart` avec `photo` JPEG/PNG) ; idempotent                  |
| `POST`          | `/campagnes-inventaire/:id/scans/lot`               | `campagnes-inventaire:scanner`                            | 1 à 200 scans, 201 avec le résultat de chacun (422 `LOT_TROP_VOLUMINEUX` au-delà)  |
| `GET`           | `/campagnes-inventaire/:id/lignes`                  | `campagnes-inventaire:read`                               | Lignes ; filtres `statut`, `zoneId`, `agentId`, `ecartValide`                      |
| `GET`           | `/campagnes-inventaire/:id/avancement`              | `campagnes-inventaire:read`                               | Total, traitées, taux de couverture, surplus, détail par statut, zone et agent     |
| `GET`           | `/campagnes-inventaire/:id/ecarts`                  | `campagnes-inventaire:read`                               | Lignes en écart (mêmes filtres que `/lignes`)                                      |
| `POST`          | `/campagnes-inventaire/:id/ecarts/:ligneId/valider` | `campagnes-inventaire:valider-ecarts`                     | Valide un écart (200) ; `commentaire` facultatif                                   |
| `POST`          | `/campagnes-inventaire/:id/ecarts/appliquer`        | `campagnes-inventaire:appliquer-ecarts`                   | Applique les écarts validés (200) ; `ligneIds` facultatif (tous les validés sinon) |
| `GET` / `POST`  | `/campagnes-inventaire/:id/documents`               | `campagnes-inventaire:read` + `documents:read` / `create` | Pièces jointes (`multipart`, champ `fichier`)                                      |
| `DELETE`        | `/campagnes-inventaire/:id/documents/:documentId`   | `campagnes-inventaire:read` + `documents:delete`          | Retire la pièce, 204 (refusé si la campagne est clôturée ou annulée)               |

Filtres de la liste : `statut` (plusieurs valeurs, séparées par des virgules),
`responsableId`, `siteId`, `agentId`, `du` / `au` (période de la campagne), `search`
(code, libellé). Tris : `code`, `dateDebut` (défaut, décroissant), `dateFin`, `statut`,
`createdAt`. Les lignes et les écarts se trient par `codeBien` (défaut, croissant),
`statutLigne` ou `scanneLe`, et `search` y porte sur le code du bien, sa désignation et le
code scanné.

**Circuit.** `PLANIFIEE → EN_COURS → CLOTUREE`, l'annulation étant possible avant la
clôture. Toute autre transition répond 409 `TRANSITION_INVALIDE`. Le démarrage exige au moins
un élément de périmètre (422 `PERIMETRE_MANQUANT`) et au moins un bien inventoriable
(422 `PERIMETRE_VIDE`) ; il crée une ligne `A_VERIFIER` pour chaque bien non supprimé du
périmètre au statut `EN_STOCK`, `EN_SERVICE` ou `EN_MAINTENANCE`. La clôture refuse les lignes
encore `A_VERIFIER` (409 `LIGNES_A_VERIFIER`, `details.nombre`) ; avec `forcer`, elles passent
à `NON_TROUVE` dans la même transaction (403 `FORCER_CLOTURE_INTERDIT` sans le droit
`forcer-cloture`). Les écarts se valident et s'appliquent pendant la campagne et après sa
clôture. Un scan ne vaut que pour une campagne `EN_COURS`.

**Statuts de ligne.**

| Statut           | Signification                                                                     | Effet de l'application                                        |
| ---------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `A_VERIFIER`     | Bien attendu, pas encore scanné                                                   | Aucun (jamais un écart)                                       |
| `TROUVE`         | Scanné à son emplacement actuel, dans le même état                                | Aucun (jamais un écart)                                       |
| `ETAT_DIFFERENT` | Scanné au bon emplacement, mais avec un état constaté différent                   | L'état du bien devient l'état constaté                        |
| `DEPLACE`        | Scanné ailleurs que dans l'emplacement actuel du bien                             | L'emplacement (et l'état s'il diffère) du bien est mis à jour |
| `NON_TROUVE`     | Jamais scanné à la clôture forcée                                                 | Aucun : constat enregistré, bien inchangé                     |
| `SURPLUS`        | Code inconnu, ou bien hors des sites de l'agent : ligne sans bien (`code_scanne`) | Aucun : constat enregistré                                    |

Le lieu constaté est comparé à l'emplacement **actuel** du bien : un transfert exécuté
pendant la campagne ne produit donc pas de faux `DEPLACE`. Un nouveau scan recalcule le statut
et annule la validation de l'écart ; un écart déjà appliqué n'est plus modifiable (409
`ECART_DEJA_APPLIQUE`). Un bien sorti ou transféré depuis la validation est ignoré à
l'application sans bloquer les autres (`ignorees`) ; la réponse indique `appliquees` (biens
réellement modifiés) et `sansEffet`.

**Droits par rôle.**

| Rôle                               | Droits sur `/campagnes-inventaire`                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------- |
| `ADMIN`, `GESTIONNAIRE_PATRIMOINE` | Tous, y compris `forcer-cloture`, `valider-ecarts`, `appliquer-ecarts`, `delete`, `restore` |
| `RESPONSABLE_SERVICE`, `AUDITEUR`  | Lecture seule                                                                               |
| `AGENT_INVENTAIRE`                 | Lire, scanner (dans ses zones) ; lire et joindre un document                                |

**Périmètre.** Une campagne est visible par un administrateur, par son créateur, par un agent
qui lui est affecté, et par tout utilisateur dont les sites contiennent un site de son
périmètre ; sinon 404. Les écritures (modification, périmètres, agents, actions) exigent en
plus que tous les sites du périmètre soient dans les sites de l'utilisateur. Un agent doit
disposer du droit `scanner` et avoir une zone interne au périmètre. Un agent affecté à une
zone ne scanne que dans cette zone (403 `ZONE_NON_AFFECTEE`) ; un superviseur, un agent sans
zone, un administrateur et un titulaire de `campagnes-inventaire:update` ne sont pas limités.
Un scan d'un code hors du champ de l'agent est rejeté (`EMPLACEMENT_INTROUVABLE`) et un code
inconnu crée un `SURPLUS`.

### Amortissements

Le calcul d'un exercice produit une ligne par bien dans `amortissements_biens` (clé
`(bien_id, exercice)`). Le moteur est pur (`src/common/depreciation/`) et n'utilise que
`decimal.js` : aucun flottant, arrondi au centime « moitié vers le haut », la dernière
dotation absorbant l'écart d'arrondi (la somme des dotations vaut exactement la base
amortissable). Les montants des réponses sont des nombres JSON ; l'audit et la base
conservent les chaînes exactes.

```bash
# Simulation : rien n'est écrit (ni lignes, ni audit) ; `calculer` est exigé quand même
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"exercice\":2026,\"siteId\":\"$SITE_ID\",\"simulation\":true}" \
  http://localhost:3000/api/v1/amortissements/calculer
# Exécution (un seul bien, ou une liste `bienIds` de 10 000 identifiants au plus)
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"exercice\":2026,\"bienIds\":[\"$BIEN_ID\"],\"simulation\":false}" \
  http://localhost:3000/api/v1/amortissements/calculer
# Plan complet d'un bien (réalisé et prévisionnel)
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/v1/biens/$BIEN_ID/plan-amortissement
# Liste d'un exercice, avec totaux et ventilations
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/v1/amortissements?exercice=2026&categorieId=$CATEGORIE_ID&sort=dotation:desc&limit=50"
# Verrouillage de l'exercice
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/v1/amortissements/exercices/2026/verrouiller
```

| Méthode | Route                                             | Permission                           | Description                                                                              |
| ------- | ------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------- |
| `POST`  | `/amortissements/calculer`                        | `amortissements:calculer`            | Calcule (`simulation: false`) ou simule (`true`, obligatoire) un exercice, 200           |
| `GET`   | `/biens/:id/plan-amortissement`                   | `amortissements:read` + `biens:read` | Plan du bien, un élément par exercice ; 404 hors périmètre                               |
| `GET`   | `/amortissements`                                 | `amortissements:read`                | Lignes d'un exercice (`exercice` obligatoire), `totaux`, `parCategorie`, `parCentreCout` |
| `POST`  | `/amortissements/exercices/:exercice/verrouiller` | `amortissements:verrouiller`         | Verrouille les lignes de l'exercice (idempotent), 200                                    |

**Corps de `calculer`.** `exercice` (1900 à 2999), `siteId`, `categorieId`, `bienIds` (10 000
identifiants uniques au plus) et `simulation` (obligatoire) ; tout autre champ est refusé
(400). La réponse donne `calcules`, `inchanges`, `verrouilles`, `supprimes`, `ignores`
(avec `code`), les totaux et les lignes (au plus 200, `tronque`), chaque ligne portant une
`action` : `CREE`, `MODIFIE`, `INCHANGE`, `VERROUILLE` ou `SUPPRIME`. Un bien est ignoré avec
l'un des codes `NON_AMORTISSABLE`, `DONNEES_INCOMPLETES`, `AVANT_MISE_EN_SERVICE`, `SORTI`,
`TOTALEMENT_AMORTI` ou `BIEN_INTROUVABLE` (hors périmètre ou inexistant).

**Liste.** Filtres : `siteId`, `categorieId`, `centreCoutId`, `bienId`, `verrouille`,
`search` (code, désignation). Tris : `codeBien` (défaut), `dotation`, `cumulAmortissements`,
`valeurNetteComptable`. `limit` ≤ 100. Les totaux portent sur l'ensemble filtré, pas sur la
page ; `parCentreCout` contient une ligne « Sans centre de coûts ». Deux requêtes SQL, quel
que soit le volume.

**Formules.** Base amortissable = valeur d'acquisition − valeur résiduelle. Début =
date de mise en service (à défaut, date d'acquisition). Durée en mois = durée du bien, à
défaut `1200 ÷ taux` arrondi au mois (le taux est un pourcentage annuel : 20 % = 60 mois).

- _Linéaire, prorata `MOIS`_ : annuité = base ÷ durée × 12 ; le mois de mise en service compte
  en entier. Exemple : 12 000 sur 36 mois, mis en service le 15/04/2022 → 2022 : 9 mois =
  3 000 ; 2023 : 4 000 ; 2024 : 4 000 ; 2025 : 3 mois = 1 000 (VNC finale 0).
- _Linéaire, prorata `JOUR`_ : la première période est proratisée aux jours de l'année
  (365 ou 366), les années pleines valent 12 mois.
- _Dégressif_ : taux linéaire (12 ÷ durée en années) × coefficient de la tranche de durée
  (`coefficients_degressifs`), appliqué à la valeur nette comptable de début de période ; dès
  que l'annuité linéaire sur la durée restante est plus forte, on bascule en linéaire.
  Exemple : 10 000 sur 60 mois, coefficient 1,75 (35 %) → 3 500, 2 275, 1 478,75, puis
  linéaire sur les 2 années restantes : 1 373,13 et 1 373,12 (la dernière absorbe l'arrondi).
  Sous 3 ans de durée, aucun coefficient ne s'applique (le plan est linéaire).
- _Sortie_ : un bien sorti en cours d'exercice est amorti jusqu'à la date de sortie ; les
  exercices suivants n'existent pas.

**Statuts d'un élément du plan.**

| Statut         | Signification                                                                          |
| -------------- | -------------------------------------------------------------------------------------- |
| `ENREGISTRE`   | Une ligne existe pour l'exercice ; `ecart` indique qu'elle diffère du calcul actuel    |
| `VERROUILLE`   | La ligne existe et l'exercice est verrouillé : elle ne change plus                     |
| `PREVISIONNEL` | Aucune ligne enregistrée : montant issu du calcul à la volée (avec `enregistre: null`) |

**Exécution.** Un calcul réel s'exécute dans une seule transaction, sous un verrou
consultatif propre à l'exercice (deux calculs de l'exercice se suivent, ils ne se mélangent
pas). Les biens sont traités par lots de 500 : le nombre de requêtes ne dépend pas du nombre
de biens. Une ligne verrouillée n'est jamais touchée ; si rien ne peut être écrit alors que
des lignes sont verrouillées : 409 `EXERCICE_VERROUILLE`. Les lignes non verrouillées d'un
bien devenu non amortissable ou sorti sont supprimées. Chaque bien créé, modifié ou supprimé
écrit une entrée d'audit `AMORTISSEMENT` dans la même transaction : un échec du journal
annule tout. Paramètres du calcul : `amortissement_prorata` (`MOIS` ou `JOUR`) et
`coefficients_degressifs` ; une valeur invalide répond 422 `PARAMETRE_INVALIDE`.

**Droits par rôle.**

| Rôle                               | Droits sur les amortissements                                   |
| ---------------------------------- | --------------------------------------------------------------- |
| `ADMIN`, `GESTIONNAIRE_PATRIMOINE` | `read`, `calculer` (y compris les simulations) et `verrouiller` |
| `RESPONSABLE_SERVICE`, `AUDITEUR`  | `read` uniquement (liste et plan)                               |
| `AGENT_INVENTAIRE`                 | Aucun                                                           |

**Périmètre.** Un utilisateur ne voit et ne calcule que les biens des sites de `users_sites`
(un administrateur voit tout). Un bien hors périmètre est ignoré (`BIEN_INTROUVABLE`) au
calcul et répond 404 pour son plan. Le verrouillage d'un exercice exige que le périmètre de
l'utilisateur couvre toutes les lignes de l'exercice (403 `PERIMETRE_INSUFFISANT` sinon) ; un
exercice sans ligne répond 422 `EXERCICE_VIDE`. Il n'existe pas de déverrouillage par l'API.

La mesure sur 10 000 biens (`npm run perf:amortissements`, base jetable créée puis supprimée
sur le serveur local) utilise les identifiants de `.env.test`.

### Import / Export Excel

Le module `src/modules/import-export/` importe des biens depuis un classeur Excel et exporte
les biens, les amortissements, un transfert et le rapport d'une campagne d'inventaire. Tous
les fichiers sont des `.xlsx` ; les réponses de téléchargement portent
`Cache-Control: no-store` et `X-Content-Type-Options: nosniff`.

```bash
# Modèle à remplir (feuilles Biens, Listes et Instructions)
curl -s -H "Authorization: Bearer $TOKEN" -o modele.xlsx \
  http://localhost:3000/api/v1/import-export/biens/modele
# Simulation : tout est contrôlé, rien n'est écrit
curl -s -H "Authorization: Bearer $TOKEN" -F mode=SIMULATION -F fichier=@biens.xlsx \
  http://localhost:3000/api/v1/import-export/biens/importer
# Exécution ; `partiel=true` importe les lignes valides malgré les autres
curl -s -H "Authorization: Bearer $TOKEN" -F mode=EXECUTION -F partiel=true -F fichier=@biens.xlsx \
  http://localhost:3000/api/v1/import-export/biens/importer
# Suivi d'un import, puis exports
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/v1/import-export/jobs/$JOB_ID
curl -s -H "Authorization: Bearer $TOKEN" -o biens.xlsx \
  "http://localhost:3000/api/v1/import-export/biens/exporter?categorieId=$CATEGORIE_ID"
curl -s -H "Authorization: Bearer $TOKEN" -o amortissements.xlsx \
  "http://localhost:3000/api/v1/import-export/amortissements/exporter?exercice=2026"
curl -s -H "Authorization: Bearer $TOKEN" -o bon.xlsx \
  http://localhost:3000/api/v1/import-export/transferts/$TRANSFERT_ID/exporter
curl -s -H "Authorization: Bearer $TOKEN" -o rapport.xlsx \
  http://localhost:3000/api/v1/campagnes-inventaire/$CAMPAGNE_ID/rapport
```

| Méthode | Route                                    | Permissions                                            | Description                                                                                                                |
| ------- | ---------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/import-export/biens/modele`            | `import-export:importer`                               | Modèle Excel ; les listes ne contiennent que les sites de l'utilisateur                                                    |
| `POST`  | `/import-export/biens/importer`          | `import-export:importer`                               | Multipart : `fichier`, `mode`, `partiel`, `genererCodesBarres` ; 201                                                       |
| `GET`   | `/import-export/jobs/:id`                | `import-export:importer`                               | Résultat d'un import (lanceur ou administrateur) ; 404 sinon                                                               |
| `GET`   | `/import-export/biens/exporter`          | `import-export:exporter` + `biens:read`                | Mêmes filtres que `GET /biens` (sans pagination), trié par code                                                            |
| `GET`   | `/import-export/amortissements/exporter` | `import-export:exporter` + `amortissements:read`       | `exercice` obligatoire ; filtres `siteId`, `categorieId`, `centreCoutId`, `verrouille` ; feuilles Amortissements et Totaux |
| `GET`   | `/import-export/transferts/:id/exporter` | `import-export:exporter` + `transferts:read`           | Bon de transfert : feuilles « Bon de transfert » et « Biens »                                                              |
| `GET`   | `/campagnes-inventaire/:id/rapport`      | `import-export:exporter` + `campagnes-inventaire:read` | Feuilles Synthèse, Lignes et Écarts                                                                                        |

**Import.** La feuille `Biens` porte les en-têtes techniques du modèle (27 colonnes, dont 8
obligatoires : `designation`, `categorie`, `site`, `localisation`, `zone`, `emplacement`,
`date_acquisition`, `valeur_acquisition`). Les références se donnent par code ; comme un code
d'emplacement n'est unique que dans sa zone, les quatre colonnes de localisation sont
nécessaires. Le code du bien est généré (`{PREFIXE}-{SITE}-{ANNEE}-{SEQ}`, comme à la création
unitaire) et ne s'importe pas. Les dates s'écrivent `AAAA-MM-JJ` ou `JJ/MM/AAAA` (ou cellule de
type date), les montants ont au plus deux décimales. Chaque ligne est validée (champs, listes de
valeurs, références, doublons de marque + numéro de série en base et dans le fichier) avec le
numéro de ligne et la colonne en cause.

- `SIMULATION` : mêmes contrôles et mêmes résultats que l'exécution, rien n'est écrit hors la
  trace du job (`PARTIEL` si certaines lignes seraient refusées, `ECHEC` si aucune ne passe).
- `EXECUTION` : une seule transaction. Sans `partiel`, une ligne en erreur annule tout
  (`ECHEC`, aucun bien créé) ; avec `partiel=true`, les lignes valides sont importées
  (`PARTIEL`). Chaque bien reçoit son code-barres (sauf `genererCodesBarres=false`) et une
  entrée d'audit `IMPORT` dont `reference_externe` est l'identifiant du job.
- Limites : 10 000 lignes de données, taille du paramètre `taille_max_upload_mo` (413 au-delà),
  1 000 lignes en erreur détaillées dans `rapportErreurs` (`rapportTronque`). Un fichier
  illisible (pas un classeur, archive piégée, colonnes inconnues ou manquantes, feuille absente)
  répond 422 avec `details.code` et `details.jobId` ; le job est conservé en `ECHEC`.
- Le classeur est lu en flux (analyseur XML SAX) après un contrôle de l'archive ZIP (nombre
  d'entrées, taille décompressée, ZIP64 et archives chiffrées refusés).

**Export.** Les fichiers sont produits en flux, par lots de 1 000 lignes : la mémoire ne dépend
pas du volume. Au-delà de 100 000 lignes, la réponse est 422 `EXPORT_TROP_VOLUMINEUX`
(affiner les filtres). Les exports respectent le périmètre de sites : un bien, un transfert ou
une campagne hors périmètre n'apparaît pas (404 pour un identifiant).

| Rôle                               | Import | Export |
| ---------------------------------- | ------ | ------ |
| `ADMIN`, `GESTIONNAIRE_PATRIMOINE` | oui    | oui    |
| `RESPONSABLE_SERVICE`, `AUDITEUR`  | non    | oui    |
| `AGENT_INVENTAIRE`                 | non    | non    |

La mesure sur 10 000 lignes (`npm run perf:import-export`, base jetable) utilise les
identifiants de `.env.test`. Les deux autres mesures, sur la même base jetable, sont
`npm run perf:biens` (liste, recherche, scan) et `npm run perf:amortissements` (calcul de
10 000 biens).

## Structure

```
src/
  main.ts, app.module.ts, app.setup.ts   # amorçage, modules globaux, pipeline HTTP
  config/                                 # schéma Joi des variables, configuration typée
  common/
    errors/                               # messages FR, erreurs PostgreSQL et body-parser
    filters/                              # filtre global d'exceptions (format section 8)
    logger/                               # pino : request id, masquage des secrets
    mail/                                 # MailService (pilotes log et smtp)
    pagination/                           # PaginationQueryDto, { data, meta }, tri sécurisé
    validation/                           # traduction FR des erreurs class-validator
    enums/                                # enums partagés
  database/
    base.entity.ts                        # BaseEntity / TrackedEntity
    naming.strategy.ts                    # noms de contraintes pk_/fk_/idx_/uq_/chk_
    data-source.ts, typeorm.options.ts    # DataSource du CLI et de l'application
    safe-typeorm.logger.ts                # journal SQL sans paramètres
    entities.ts                           # liste des 35 entités
    migrations/                           # migrations versionnées
    seeds/                                # catalogue des permissions, matrice des rôles, seed
  modules/
    auth/                                 # JWT, sessions, guards, mot de passe, permissions
    users/, roles/                        # gestion des comptes, des rôles et des permissions
    settings/                             # lecture en cache et endpoints /parametres
    <domaine>/                            # un module par domaine (entities/, dto/)
test/                                     # tests e2e (utils/ : application de test, fixtures)
docs/                                     # DATA_MODEL.md, ROLES_PERMISSIONS.md, ASSUMPTIONS.md
scripts/                                  # requêtes SQL de vérification et de documentation
```
