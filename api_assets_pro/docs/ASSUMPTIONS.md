# Hypothèses et écarts — ASSET PRO API

Ce document recense les décisions prises lorsque la spécification
(`prompt-asset-pro-api.md`) ou la consigne de phase était muette, ambiguë ou
contradictoire, ainsi que tout écart assumé. Chaque phase complète ce fichier.

## Phase 1 — Socle technique et modèle de données

### Stack et outillage

- **H1-01 — NestJS 11 plutôt que la dernière version majeure.** NestJS 12 est publié
  uniquement en ESM, alors que la CLI TypeORM (`typeorm-ts-node-commonjs`), `ts-jest` et
  l'écosystème des migrations fonctionnent nativement en CommonJS. Le projet reste donc en
  NestJS 11 (CommonJS), avec TypeORM 0.3.x, Node ≥ 20 (développé avec Node 24) et
  PostgreSQL ≥ 18 (`uuidv7()` l'exige ; `NULLS NOT DISTINCT` reste nécessaire).
  L'image Docker est `postgres:18-alpine` et son volume se monte sur `/var/lib/postgresql`
  (voir H3-02). _Jusqu'à la phase 2, le plancher documenté était PostgreSQL ≥ 15 et
  l'image `postgres:17-alpine`._
- **H1-02 — Pas de Swagger**, conformément à la consigne de phase : `@nestjs/swagger` n'est
  pas installé.
- **H1-03 — Logger structuré : `nestjs-pino`.** Sortie en JSON, ou `pino-pretty` en
  développement. Identifiant de requête dans l'en-tête `X-Request-Id`, repris du client
  s'il respecte `^[A-Za-z0-9._-]{8,100}$`, sinon généré (UUID v4). Les en-têtes
  `Authorization` et `Cookie` ainsi que les champs de mot de passe et de jeton sont masqués
  (`[MASQUÉ]`). Les appels à `/api/health` ne sont pas journalisés.
- **H1-04 — Limitation de débit en mémoire** (`@nestjs/throttler`) : 120 requêtes par
  minute et par client par défaut. Le stockage en mémoire suffit pour une instance unique ;
  un stockage partagé (Redis) sera nécessaire en cas de mise à l'échelle horizontale.
  `THROTTLE_AUTH_LIMIT` s'applique aux routes `/auth/*` depuis la phase 2 (voir H2-10).
- **H1-05 — Validation de l'environnement par Joi** au démarrage. L'API refuse de démarrer
  si une variable obligatoire manque, si les secrets JWT font moins de 32 caractères ou
  sont identiques, ou si `MAIL_DRIVER=smtp` est choisi sans `SMTP_HOST`. Le CLI TypeORM ne
  valide que les variables `DB_*`.
- **H1-06 — `MAIL_DRIVER` vaut `log` ou `smtp`.** Avec `log`, l'e-mail est écrit dans les
  journaux, ce qui permet de développer sans serveur SMTP. La variable est déclarée dès la
  phase 1 et implémentée en phase 2 (voir H2-11).

### Routes et format des réponses

- **H1-07 — `/api/health` est hors du préfixe `/api/v1`.** La consigne demande
  explicitement `/api/health`. Les sondes d'orchestration (Docker, Kubernetes) n'ont ainsi
  pas à suivre les versions de l'API. La réponse reprend le format standard de
  `@nestjs/terminus` (`status`, `info`, `error`, `details`) en 200. En 503, elle prend le
  format d'erreur uniforme, avec `details: { database: 'down' }` et sans aucun message
  technique (hôte, port…).
- **H1-08 — Format d'erreur (section 8)** : `{ statusCode, error, message, details?, path,
timestamp, requestId }`.
  - `error` est un libellé français du statut HTTP.
  - Les messages par défaut anglais de NestJS sont remplacés par des messages français.
  - Les erreurs de validation renvoient `details: [{ champ, messages[] }]`, avec des chemins
    pointés pour les objets imbriqués (`lignes.0.bienId`).
  - Les messages par défaut de class-validator sont traduits par contrainte ; les messages
    personnalisés des DTO sont conservés tels quels.
- **H1-09 — Correspondance des erreurs PostgreSQL :**

  | Erreur PostgreSQL                               | Statut HTTP                                                                              |
  | ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
  | Unicité (`23505`)                               | 409, `details: { champs, contrainte }` ; les valeurs en conflit ne sont jamais renvoyées |
  | FK encore référencée à la suppression (`23503`) | 409, `details: { tableLiee }`                                                            |
  | FK vers une ligne inexistante (`23503`)         | 422                                                                                      |
  | NOT NULL (`23502`) ou CHECK (`23514`)           | 422                                                                                      |
  | Format invalide (`22P02`), date invalide        | 400                                                                                      |
  | Valeur trop longue ou hors limites              | 422                                                                                      |
  | Sérialisation, deadlock, verrou indisponible    | 409                                                                                      |
  | Écriture dans le journal d'audit (`AP001`)      | 409                                                                                      |
  | Toute autre erreur                              | 500 générique, détail uniquement dans les journaux                                       |

  Le verrou optimiste TypeORM donne un 409, `EntityNotFoundError` un 404.

- **H1-10 — Erreurs du parseur JSON.** Un corps JSON mal formé renvoie 400 et un corps de
  plus de 1 Mo renvoie 413, avec un message français et le `requestId`. Un middleware est
  placé juste après le parseur, car NestJS renverrait sinon le message anglais brut, qui
  recopie une partie du corps reçu. L'identifiant de requête est attribué avant le parseur.
- **H1-11 — Champs JSON de la pagination** : `{ data, meta: { total, page, limit,
totalPages } }`, avec `page` à 1 par défaut, `limit` à 20 par défaut et 100 au maximum.
  Le tri suit le format `sort=champ:asc,autre:desc` ; seuls les champs déclarés autorisés
  par chaque liste sont acceptés, ce qui empêche le tri sur une colonne arbitraire.
  `search` fait au plus 100 caractères et ses espaces de début et de fin sont retirés.
  `totalPages` vaut 0 pour une liste vide.
- **H1-12 — CORS en liste blanche** (`CORS_ORIGINS`, origines séparées par des virgules),
  avec `credentials: true`. Les requêtes sans en-tête `Origin` (application mobile, appels
  serveur à serveur) sont acceptées, car CORS ne s'applique qu'aux navigateurs. Les en-têtes
  exposés sont `X-Request-Id` et `Content-Disposition` (exports de la phase 7).

### Modèle de données : tables

- **H1-13 — Table ajoutée : `jetons_reinitialisation`.** Elle figure dans la liste des 35
  tables de la consigne de phase, mais pas dans la section 4 de la spécification, qui
  évoque seulement un « jeton à usage unique, expiration 1 h » (section 5). Ses colonnes
  sont donc un choix : `user_id`, `jeton_hash` (unique ; le jeton n'est jamais stocké en
  clair), `expire_le`, `utilise_le`, `ip`, `user_agent`. La table n'a pas de suppression
  logique, car les jetons sont purgés. _Phase 2 : `jeton_hash` et `expire_le` sont
  renommés `token_hash` et `expires_at` (voir H2-01)._
- **H1-14 — Colonnes ajoutées à `users` : `tentatives_echouees`** (int, défaut 0, ≥ 0) et
  **`verrouille_jusqu_a`** (timestamptz). La section 5 impose un verrouillage temporaire
  après 5 échecs consécutifs ; ces deux colonnes le permettent sans table supplémentaire.
  La durée vient du paramètre `duree_verrouillage_connexion_min`. _Phase 2 :
  `tentatives_echouees` est renommée `tentatives_echec` (voir H2-01)._
- **H1-15 — Aucune autre table ajoutée, renommée ou supprimée.** Les 35 tables
  correspondent exactement à la liste de la consigne de phase.
- **H1-16 — Exceptions à la règle de langue.** Certains noms anglais imposés par la
  spécification sont conservés tels quels :
  - tables `users`, `users_roles`, `users_sites`, `roles`, `permissions`,
    `roles_permissions`, `refresh_tokens`, `import_jobs` ;
  - colonnes de `BaseEntity` (`created_at`, `updated_at`, `created_by`, `updated_by`,
    `deleted_at`) ;
  - colonnes `token_hash`, `expires_at`, `revoked_at`, `user_agent`, `mime_type`,
    `uploaded_by`, `user_id`.

  Les renommer aurait contredit le texte de la spécification.

- **H1-17 — `famille_biens` et `categorie_biens` restent au singulier**, comme dans la
  spécification. La règle « tables au pluriel » n'est pas appliquée à ces deux noms.
- **H1-18 — Le modèle `docs/modele-de-donnees-tables.md` n'est pas suivi.** Le dépôt
  contient, hors de l'API, un modèle à 73 tables. Il n'a pas été suivi, car la
  spécification de l'API et la consigne de phase (35 tables) font foi.

### Modèle de données : colonnes communes et suppression logique

- **H1-19 — Choix de la classe de base par table :**
  - **`BaseEntity`** (avec `deleted_at`) pour toutes les tables métier, comme le demande la
    section 3.3.
  - **`TrackedEntity`** (mêmes colonnes, sans `deleted_at`) pour les tables techniques ou
    les lignes rattachées à un en-tête, dont le cycle de vie suit celui du parent ou qui
    sont purgées : `refresh_tokens`, `jetons_reinitialisation`, `sequences_codes`,
    `transferts_biens_lignes`, `campagnes_perimetres`, `campagnes_agents` et
    `campagnes_inventaire_lignes`. Pour cette dernière, l'exception est prévue par la
    spécification.
  - **Tables de jointure pures** (`users_roles`, `users_sites`, `roles_permissions`,
    `services_centres_couts`, `biens_documents`, `transferts_documents`,
    `campagnes_documents`) : uniquement la clé composite et les colonnes métier
    (`principal`, `date_lien`), avec `ON DELETE CASCADE`.
  - **`journal_audit_biens`** : uniquement `id` et `created_at`, car le journal est en ajout
    seul.
- **H1-20 — `created_by` et `updated_by` sont des FK logiques**, sans contrainte en base,
  comme le décrit la section 3.3. Des FK physiques vers `users` sur les 35 tables auraient
  multiplié les dépendances circulaires et bloqué toute suppression d'utilisateur.
- **H1-21 — Les unicités de codes sont insensibles à la casse** (`lower(code)`). Cela
  évite des doublons comme `ABJ` et `abj`. Les recherches exactes par code devront
  utiliser `lower(code) = lower($1)` pour exploiter l'index. Les emails et matricules
  suivent la même règle.
- **H1-22 — `codes_barres.valeur` est unique globalement et sensible à la casse**, sans
  condition sur `deleted_at`, conformément à l'exception de la section 3.3.
  `uq_codes_barres_bien_id_actif` ne retient que les codes actifs et non supprimés.

### Modèle de données : contraintes et types

- **H1-23 — Énumérations.** Les valeurs sont celles de la spécification. Une seule a été
  définie faute de liste : **`emplacements.type`**, qui accepte BUREAU, SALLE, ENTREPOT,
  ATELIER, LOCAL_TECHNIQUE et AUTRE, d'après les exemples de la section 4.2 (« bureau,
  salle, entrepôt… »).
- **H1-24 — Longueurs non précisées par la spécification :**

  | Champ                   | Longueur                                                                                                            |
  | ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
  | Codes                   | varchar(30), sauf `roles.code` (50) et `permissions.code` (100)                                                     |
  | Libellés et noms        | 150 (200 pour le libellé de campagne ; 100 pour les noms et prénoms des utilisateurs, imposés par la spécification) |
  | Raison sociale          | 200                                                                                                                 |
  | Adresses                | 255                                                                                                                 |
  | Références de transfert | 30                                                                                                                  |
  | Valeur de code-barres   | 255                                                                                                                 |
  | Hachages de jetons      | 255                                                                                                                 |
  | `ip`                    | 45 (IPv6)                                                                                                           |
  | `user_agent`            | 500                                                                                                                 |
  | Clé de paramètre        | 100, au format `^[a-z0-9_]+$`                                                                                       |

- **H1-25 — Les taux sont des pourcentages** de 0 à 100 (`numeric(7,4)`). Par exemple,
  20 % est stocké `20.0000`, et non `0.2`.
- **H1-26 — `biens_immos.devise` n'a pas de valeur par défaut en base.** La spécification
  la fait dépendre du paramètre `devise_defaut` (XAF), qui est modifiable sans
  redéploiement. Une valeur par défaut SQL figée contredirait ce paramètre. Le service des
  biens (phase 3) appliquera le paramètre ; la base impose seulement `^[A-Z]{3}$`.
- **H1-27 — Contraintes de cohérence ajoutées**, qui découlent directement des règles de la
  spécification :
  - `valeur_residuelle <= valeur_acquisition` ;
  - un bien ou un service ne peut pas être son propre parent ;
  - `valideur_id <> demandeur_id` (séparation des tâches lors d'un transfert) ;
  - `date_fin >= date_debut` pour les campagnes et les périodes d'amortissement ;
  - une catégorie non amortissable a obligatoirement le mode `NON_AMORTISSABLE` ;
  - un code-barres inactif a une date de désactivation ;
  - un périmètre de campagne avec une zone a aussi une localisation ;
  - une ligne d'inventaire sans bien est une ligne SURPLUS avec un `code_scanne`.
- **H1-28 — Unicités ajoutées :**
  - (`campagne_id`, `code_scanne`) pour les lignes en surplus. Un même code inconnu scanné
    deux fois ne crée ainsi qu'une seule ligne, ce qui rend le scan idempotent en cas
    de double envoi. Le mobile est toujours connecté.
  - Au plus un centre de coûts `principal` par service.
  - `NULLS NOT DISTINCT` sur `campagnes_agents` (`campagne_id`, `user_id`, `zone_id`) et
    sur les périmètres de campagne. Sans cela, un même agent pourrait être affecté deux
    fois à « toute la campagne », car `zone_id` est alors NULL.
- **H1-29 — La nature d'un bien n'est stockée que sur `famille_biens`.** La catégorie ne
  la porte pas ; elle s'obtient par la jointure catégorie → famille (section 4.4).
- **H1-30 — `journal_audit_biens.user_id` est nullable**, pour les actions système (tâches
  planifiées, calculs automatiques). La règle « en ajout seul » est **imposée en base** :
  un trigger refuse UPDATE, DELETE et TRUNCATE, même en accès SQL direct.
- **H1-31 — FK circulaires en `ON DELETE NO ACTION`.** `fk_users_service_id` et
  `fk_services_responsable_id` sont `DEFERRABLE INITIALLY DEFERRED`. PostgreSQL n'autorise
  pas `RESTRICT` sur une contrainte différable. `NO ACTION` interdit tout autant la
  suppression d'une ligne référencée, mais le contrôle a lieu à la fin de la transaction.
- **H1-32 — Les colonnes `numeric` et `date` sont typées `string` dans les entités.** Le
  pilote `pg` les renvoie ainsi, ce qui évite les pertes de précision des montants et les
  décalages de fuseau horaire des dates. La conversion se fera dans les DTO de réponse.

### Migration

- **H1-33 — Migration générée puis complétée à la main.** TypeORM ne sait pas générer les
  index partiels, les index sur expression, `NULLS NOT DISTINCT`, l'index GIN trigramme,
  les index `DESC`, l'extension ni le trigger. Ces objets ont été ajoutés à la main et
  déclarés sur les entités avec `synchronize: false`. `npm run migration:check` confirme
  qu'il n'y a **aucun écart** entre les entités et la base migrée.
- **H1-34 — `down()` supprime aussi l'extension `pg_trgm`**, pour que le retour arrière
  soit complet. Si l'extension est partagée avec d'autres schémas de la même base, il faut
  retirer cette ligne avant tout `revert` en production.
- **H1-35 — L'extension `pgcrypto` n'est pas installée.** `gen_random_uuid()` est natif
  depuis PostgreSQL 13. Depuis la phase 3, le défaut des clés `id` est `uuidv7()`
  (PostgreSQL 18, sans extension) ; `gen_random_uuid()` n'est rétabli que par le `down()`
  de `UseUuidV7Defaults`.

### Vérifications et environnement

- **H1-36 — Docker n'a pas pu être exécuté sur le poste de développement** (Docker Desktop
  et WSL absents). Le `Dockerfile` et le `docker-compose.yml` sont fournis, mais la
  vérification `docker compose up` n'a pas pu être lancée. Les autres vérifications
  (migrations, SQL, tests, health) ont été faites sur une instance PostgreSQL 18 locale. Le
  conteneur de l'API ne lance pas les migrations au démarrage : un service `migrate`
  dédié les exécute, et l'API ne démarre que s'il réussit.
- **H1-37 — Les tests e2e utilisent une base dédiée**, dont le nom doit se terminer par
  `_test` (garde-fou : le test de migration supprime et recrée le schéma). Elle est créée
  automatiquement si elle n'existe pas.

## Phase 2 — Authentification, autorisations, utilisateurs et rôles

### Étape 0 : alignement du schéma

- **H2-01 — Deuxième migration `AlignSecurityColumns1795572000000` (renommages de
  colonnes, aucune table ajoutée ni supprimée).** La consigne de phase 2 cite, pour la
  section 4.1, des colonnes que la spécification présente dans le dépôt ne contient pas :
  `users.tentatives_echec`, `users.verrouille_jusqu_a` et la table `jetons_reinitialisation`
  avec `user_id`, `token_hash`, `expires_at`, `utilise_le`, `ip`. La consigne de phase a été
  suivie, car c'est la seule source qui nomme ces colonnes. La migration renomme :
  - `users.tentatives_echouees` → `tentatives_echec` (et la contrainte
    `chk_users_tentatives_echouees` → `chk_users_tentatives_echec`) ;
  - `jetons_reinitialisation.jeton_hash` → `token_hash` (et l'index unique
    `uq_jetons_reinitialisation_jeton_hash` → `uq_jetons_reinitialisation_token_hash`) ;
  - `jetons_reinitialisation.expire_le` → `expires_at`.

  `down()` rétablit les anciens noms. Les colonnes `user_id`, `utilise_le`, `ip` et
  `verrouille_jusqu_a` existaient déjà. Une migration a été ajoutée plutôt que de modifier
  la migration initiale, qui peut déjà avoir été appliquée.

- **H2-02 — Écart conservé sur `jetons_reinitialisation` : `user_agent` et les colonnes de
  `TrackedEntity`** (`created_at`, `updated_at`, `created_by`, `updated_by`). La consigne ne
  les liste pas, mais elles ne gênent aucun usage et servent l'investigation en cas
  d'abus. Elles sont conservées.

### Authentification

- **H2-03 — Les deux jetons sont des JWT HS256** (émetteur `asset-pro-api`, audience
  `asset-pro`), signés avec deux secrets distincts. L'access token porte `sub` (utilisateur)
  et `sid` (session) ; le refresh token porte `sub` et `jti`, qui est l'identifiant de sa
  ligne dans `refresh_tokens`. Seul le SHA-256 du refresh token est stocké.
- **H2-04 — Les durées de vie restent `JWT_ACCESS_EXPIRES_IN` (15 min) et
  `JWT_REFRESH_EXPIRES_IN` (7 j)**, validées au format `^\d+[smhd]$`. La réponse de
  connexion indique `expiresIn` et `refreshExpiresIn` en secondes, ainsi que
  `doitChangerMdp`.
- **H2-05 — Réutilisation d'un refresh token révoqué.** Lecture stricte de la section 5 :
  présenter **n'importe quel** jeton révoqué (remplacé par rotation, fermé par une
  déconnexion, un changement ou une réinitialisation de mot de passe) révoque toutes les
  sessions de l'utilisateur et renvoie 401. Un ancien appareil dont la session a été
  fermée ferme donc aussi les autres sessions s'il tente un rafraîchissement ; c'est le
  comportement le plus sûr.
- **H2-06 — Un access token reste valide jusqu'à son expiration (15 min au plus) après la
  révocation de son refresh token** (déconnexion, changement de mot de passe), car il n'est
  pas vérifié en base à chaque requête. Exception : un compte désactivé ou supprimé est
  refusé immédiatement, car le guard lit l'état du compte (cache de 60 s, vidé à chaque
  modification sur l'instance qui la traite).
- **H2-07 — `POST /auth/logout` est une route publique**, authentifiée par la possession du
  refresh token (même expiré). Un client dont l'access token a expiré peut ainsi toujours
  fermer sa session. Un jeton inconnu renvoie 401.
- **H2-08 — Échecs de connexion : un 401 unique** (« Identifiants invalides ou compte
  temporairement verrouillé. ») pour un e-mail inconnu, un mauvais mot de passe, un compte
  verrouillé ou désactivé. Un hachage factice est vérifié quand le compte n'existe pas,
  pour des temps de réponse comparables. Un échec pendant un verrouillage ne prolonge pas
  le verrouillage ; après son expiration, le compteur repart de 1.
- **H2-09 — Mot de passe oublié traité en arrière-plan.** La réponse (200, message
  générique) part avant la recherche du compte et l'envoi de l'e-mail, ce qui rend le
  temps de réponse identique que l'adresse existe ou non. Une nouvelle demande invalide
  les jetons précédents non utilisés au lieu de les supprimer, pour garder la trace des
  demandes : leur `expires_at` reçoit la valeur de leur `created_at`, un marqueur qu'aucun
  jeton valide ne peut porter (durée minimale de 5 minutes). Cette invalidation ne dépend
  donc pas de l'horloge. Aucun e-mail n'est envoyé pour un compte désactivé ou supprimé.
- **H2-10 — Limitation de débit stricte sur `/auth/*`** (`THROTTLE_AUTH_LIMIT` requêtes
  par minute, 10 par défaut), comptée **par route et par adresse IP**. `GET /auth/me` n'y
  est pas soumis : c'est une lecture authentifiée appelée à chaque ouverture de
  l'application. Derrière un proxy, `TRUST_PROXY=true` est nécessaire pour que l'IP réelle
  soit utilisée.
- **H2-11 — Service d'e-mail.** `MAIL_DRIVER=smtp` utilise nodemailer ; `MAIL_DRIVER=log`
  écrit l'e-mail dans les journaux. En production, le pilote `log` reste autorisé (le
  `docker-compose` force `NODE_ENV=production` alors que `.env.example` propose `log`),
  mais il ne journalise que l'objet et le destinataire masqué, jamais le contenu ni le lien
  de réinitialisation.
- **H2-12 — Lien de réinitialisation** : `FRONTEND_RESET_PASSWORD_URL?token=…`. Le jeton
  opaque (32 octets aléatoires, base64url) est valable `PASSWORD_RESET_TOKEN_TTL_MINUTES`
  minutes (60 par défaut).
- **H2-13 — Paramètres argon2id** : recommandations OWASP (m = 19 456 Kio, t = 2, p = 1).
  Le mot de passe fait au plus 128 caractères, pour borner le coût du hachage.

### Autorisations

- **H2-14 — Le rôle ADMIN a toujours toutes les permissions**, même si une permission
  manque dans `roles_permissions`. Ses permissions ne sont pas modifiables via l'API (409
  `ROLE_ADMIN_NON_MODIFIABLE`) et le seed les resynchronise.
- **H2-15 — Un administrateur voit tous les sites** (`SiteScopeService` renvoie
  `{ tous: true }`). Les autres utilisateurs ne voient que les sites de `users_sites`.
- **H2-16 — Seul un administrateur peut gérer un compte administrateur** (modifier,
  désactiver, supprimer, déverrouiller, changer ses sites) **ou attribuer et retirer le
  rôle ADMIN** (403 `ADMINISTRATEUR_REQUIS`). Sans cette règle, la permission
  `users:update` suffirait pour s'octroyer le rôle ADMIN.
- **H2-17 — Un utilisateur peut modifier ses propres rôles**, mais la règle du dernier
  administrateur actif s'applique (409 `DERNIER_ADMINISTRATEUR`). Supprimer ou désactiver
  son propre compte reste interdit (409 `ACTION_SUR_PROPRE_COMPTE`). Les opérations
  susceptibles de retirer le dernier administrateur sont sérialisées par un verrou
  consultatif PostgreSQL.
- **H2-18 — Codes d'erreur** dans `details.code` : `AUTHENTIFICATION_REQUISE`,
  `JETON_INVALIDE`, `SESSION_INVALIDE`, `IDENTIFIANTS_INVALIDES`,
  `CHANGEMENT_MOT_DE_PASSE_REQUIS`, `PERMISSION_REFUSEE` (avec `permissionsRequises`),
  `ACTION_SUR_PROPRE_COMPTE`, `ADMINISTRATEUR_REQUIS`, `DERNIER_ADMINISTRATEUR`,
  `ROLE_SYSTEME`, `ROLE_UTILISE` (avec `nbUtilisateurs`), `ROLE_ADMIN_NON_MODIFIABLE`.

### Utilisateurs, rôles et permissions

- **H2-19 — Routes d'action en français** : `POST /users/:id/activer`, `/desactiver`,
  `/deverrouiller` et `/restore` (ce dernier comme `restore` à la section 8). Elles exigent
  `users:update` (`users:restore` pour la restauration).
- **H2-20 — Le mot de passe d'un utilisateur ne se modifie pas via `PATCH /users/:id`.**
  L'administrateur le fixe à la création (avec `doit_changer_mdp = true`) ; ensuite seul
  l'utilisateur le change (`change-password`) ou le réinitialise (mot de passe oublié).
- **H2-21 — Le code d'un rôle est immuable** après création (format
  `^[A-Z][A-Z0-9_]{1,49}$`). Un rôle créé via l'API n'est jamais `systeme`. Un rôle
  attribué à des utilisateurs non supprimés ne peut pas être supprimé (409
  `ROLE_UTILISE`).
- **H2-22 — Permissions ajoutées au catalogue** sans figurer explicitement dans la
  spécification : `permissions:read` (lister les permissions),
  `campagnes-inventaire:valider-ecarts` et `amortissements:read`. Le catalogue complet
  (101 permissions) et la matrice des rôles sont dans `docs/ROLES_PERMISSIONS.md`, généré
  par `npm run docs:roles` et contrôlé par un test unitaire.

### Seed

- **H2-23 — `ADMIN_PASSWORD` devient `ADMIN_INITIAL_PASSWORD`**, le nom imposé par la
  consigne de phase 2. Aucun mot de passe n'a de valeur par défaut : le seed échoue si le
  compte administrateur doit être créé sans mot de passe conforme à la politique.
- **H2-24 — Idempotence et respect des modifications.** Le seed :
  - crée les permissions manquantes et restaure celles supprimées logiquement ;
  - crée les rôles manquants ; pour un rôle existant, il n'ajoute que les permissions
    **créées par cette exécution**, afin de ne pas annuler un retrait fait par un
    administrateur ; ADMIN reçoit toujours toutes les permissions ;
  - ne crée l'administrateur que s'il n'existe pas (son mot de passe n'est jamais
    réécrit) ;
  - ne crée que les paramètres absents (les valeurs modifiées sont conservées).

  Deux exécutions simultanées sont sérialisées par un verrou consultatif.

### Tests

- **H2-25 — Les tests e2e ne vident que les tables de sécurité** (`DELETE`, jamais
  `TRUNCATE`) : `refresh_tokens`, `jetons_reinitialisation`, `users_roles`, `users_sites`,
  `roles_permissions`, `users`, `services`, `sites`, `roles`, `permissions`, `parametres`.
  `journal_audit_biens` n'est jamais touché. Les mots de passe de test sont générés
  aléatoirement à chaque exécution, et le service d'e-mail est remplacé par une capture
  en mémoire.

## Phase 3 — Référentiels, paramètres et identifiants v7

### Étape 0

- **H3-01 — Une seule spécification.** Le fichier obsolète `prompt-asset-pro-api (1).md`
  n'était pas dans le dépôt. La spécification courante est `prompt-asset-pro-api.md`, à la
  racine du dépôt. Les sections 3.3, 4 et 6.1 ont été relues : la section 4.1 (colonnes de
  verrouillage, `jetons_reinitialisation`) correspond déjà à la migration de la phase 2.
  L'écart restant était le défaut `gen_random_uuid()` des clés primaires.
- **H3-02 — PostgreSQL 18 obligatoire.** `uuidv7()` est natif, sans extension. L'image
  Docker est `postgres:18-alpine`. Le volume se monte sur `/var/lib/postgresql` (et non
  `/var/lib/postgresql/data`) : à partir de PostgreSQL 18 le répertoire de données est
  versionné à l'intérieur de ce chemin. Un volume créé avec PostgreSQL 17 doit être
  recréé (`docker compose down -v`). Le poste de développement utilisé pour les
  vérifications est déjà en PostgreSQL 18.6.
- **H3-03 — Identifiants générés par l'application.** Le `jti` d'un refresh token et
  l'identifiant de requête, lorsqu'il est créé par l'API, viennent de `v7()` du paquet
  `uuid` (version 11, build CommonJS). Les lignes métier laissent PostgreSQL appliquer
  `DEFAULT uuidv7()`. Les identifiants déjà stockés ne sont pas réécrits.
- **H3-04 — Plus d'avertissement `LegacyRouteConverter`.** Le middleware de journalisation
  est enregistré sur `{*splat}` (joker nommé de path-to-regexp v8). Avec le préfixe
  global, la route devient `/api/v1/{*splat}`.
- **H3-05 — Préfixe de catégorie.** `prefixe_code` est unique parmi les catégories non
  supprimées (`uq_categorie_biens_prefixe_code` sur `lower(prefixe_code)`). La contrainte
  CHECK passe de 1–10 à 2–10 caractères, dans la migration
  `UniqueCategoryCodePrefix` (la migration initiale n'est pas modifiée). L'API met le
  préfixe en majuscules et retire les espaces avant l'écriture.

### Référentiels

- **H3-06 — Périmètre des sites.** `SiteScopeService` filtre `sites`, `localisations`,
  `zones` et `emplacements`. Un élément hors périmètre répond 404. Une liste filtrée sur
  un site hors périmètre est vide. Un non-administrateur sans ligne dans `users_sites` ne
  voit aucun lieu. Les services, centres de coûts, fournisseurs, familles et catégories
  sont globaux pour quiconque a la permission `read`. Un gestionnaire qui crée un site ne
  le voit qu'une fois qu'un administrateur le lui a affecté.
- **H3-07 — Suppression utilisée.** Le 409 `RESSOURCE_UTILISEE` porte
  `details.dependances` : un tableau `{ table, nombre }` des références non supprimées,
  calculé en une seule requête. Les relations comptées sont celles de la consigne de
  phase (enfants et biens). Les campagnes et les transferts ne sont pas encore comptés ;
  leur clé étrangère bloquerait quand même la suppression.
- **H3-08 — Changement de parent.** Refusé (409 `PARENT_AVEC_BIENS`) dès que l'élément ou
  un descendant porte un bien non supprimé, y compris si le nouveau parent reste sur le
  même site. Cela concerne `siteId` d'une localisation, `localisationId` d'une zone,
  `zoneId` d'un emplacement, `familleId` d'une catégorie et `siteId` d'un service. Le
  `parentId` d'un service n'est contrôlé que pour les cycles (409 `CYCLE_SERVICE`, une
  requête récursive). Le changement de site d'un service n'est pas filtré par le
  périmètre, les services étant globaux, mais le site cible doit exister.
- **H3-09 — Catégorie amortissable.** Si `amortissable` est faux, le mode doit être
  `NON_AMORTISSABLE` (422 avant la base). S'il est vrai, le mode ne peut pas être
  `NON_AMORTISSABLE`, la durée en mois doit être strictement positive et le taux un
  pourcentage de 0 à 100. La contrainte CHECK de la phase 1 n'impose que le premier sens.
- **H3-10 — Paramètres.** `PUT /parametres/:cle` est le seul moyen de modifier une valeur.
  Une clé inconnue répond 404 ; `modifiable = false` répond 409 `PARAMETRE_NON_MODIFIABLE`.
  Une clé présente en base sans règle de validation répond 422. `devise_defaut` et
  `amortissement_prorata` sont passés en majuscules. Le cache de `SettingsService` est
  invalidé tout de suite. Le changement est un journal structuré (utilisateur, clé,
  ancienne et nouvelle valeur) et met à jour `updated_by` / `updated_at`.
  `journal_audit_biens` n'est pas utilisé.
- **H3-11 — Listes.** Le filtre `actif` est optionnel : sans lui, les éléments inactifs
  non supprimés restent visibles. La recherche est insensible à la casse, sur les
  colonnes textuelles principales, avec échappement de `%` et `_`.
- **H3-12 — Restauration.** Une ressource qui n'est pas supprimée répond 409
  `DEJA_ACTIF`. Si le parent est supprimé, 409 `PARENT_SUPPRIME`. Un code repris
  entre-temps produit le 409 d'unicité de la base.
- **H3-13 — Matrice et jeu de démonstration.** `AGENT_INVENTAIRE` a maintenant la lecture
  de tous les référentiels ; les autres rôles non administrateurs restent en lecture
  seule ; `parametres:update` reste réservé à `ADMIN`. Le seed de la phase 2 n'ajoute
  ces lectures à un rôle déjà créé que s'il est recréé (H2-24). `npm run seed:demo` est
  distinct de `npm run seed`, idempotent par code (il ne réécrit pas une ligne existante)
  et refusé si `NODE_ENV=production`, sauf `--allow-production`.
- **H3-14 — Arborescence.** `GET /sites/:id/arborescence` fait exactement trois requêtes
  (`arborescence-site`, `arborescence-localisations`, `arborescence-descendants`). Le site
  et les zones n'ont pas de colonne `type` : le champ vaut `null`. `nombreEnfants` compte
  les enfants directs ; un emplacement en a zéro.
- **H3-15 — Téléphone fournisseur.** Les espaces et les points sont retirés. Le reste
  (indicatif, chiffres) est conservé.
- **H3-16 — Nombres.** Les coordonnées et les taux sont stockés en `numeric` (chaîne côté
  TypeORM, hypothèse H1-32) et renvoyés en nombres JSON.
- **H3-17 — Remise à zéro des tests.** Depuis cette phase, l'utilitaire e2e supprime aussi
  les référentiels et les biens qui ne sont pas cités dans `journal_audit_biens`. Le
  journal d'audit n'est toujours ni modifié ni vidé.

## Phase 4 — Biens, codes-barres, documents, audit

- **H4-01 — Spécification relue.** Les sections 4.4, 6.2, 7.1 et 7.2 de la spécification
  à jour sont couvertes par cette phase. Aucune table n'a été ajoutée, renommée ou
  supprimée. Les migrations déjà livrées n'ont pas été modifiées.
- **H4-02 — Matrice des rôles système.** `SyncSystemRolesMatrix` ajoute les permissions
  manquantes et les droits manquants des rôles `systeme`, avec `ON CONFLICT DO NOTHING`.
  Elle ne retire rien : un administrateur qui a retiré un droit le conserve ainsi.
  `down()` est vide pour la même raison. Le seed reste celui d'une installation neuve.
  La permission ajoutée est `biens:annuler-sortie`, accordée au seul rôle `ADMIN`.
  `AGENT_INVENTAIRE` conserve `documents:create` (ajouts seulement).
- **H4-03 — Site créé par un non-administrateur.** Corrige H3-06 pour le créateur : le
  site est inséré dans `users_sites` dans la même transaction, puis le cache
  d'autorisation de cet utilisateur est invalidé. Un autre utilisateur ne le voit pas
  tant qu'il ne lui est pas affecté.
- **H4-04 — État par défaut.** L'API enregistre `BON` à la création. La colonne, créée
  en phase 1, a encore le défaut SQL `NEUF`. Ce défaut n'est pas modifié : une migration
  déjà livrée ne change pas.
- **H4-05 — Emplacement.** Obligatoire dans le corps de création, nullable en base.
  Un stock est un emplacement `ENTREPOT`. Hors périmètre, la réponse est 404.
- **H4-06 — Montants et code.** Les montants arrivent en nombre JSON, passent par
  `decimal.js` et sont stockés en `numeric(18,2)`. Le code n'est jamais modifiable.
  Au-delà de 99999, la séquence s'affiche sur plus de cinq chiffres. `coefficientDegressif`
  reste nul s'il n'est pas fourni.
- **H4-07 — Numéro de série.** L'unicité est l'index partiel
  `uq_biens_immos_marque_numero_serie` (insensible à la casse, biens non supprimés).
  Le 409 `NUMERO_SERIE_DEJA_UTILISE` indique le `codeBien` déjà porteur.
- **H4-08 — Annulation de sortie.** L'action d'audit est `MODIFICATION` avec
  `referenceExterne = ANNULATION_SORTIE`, et non une action nouvelle. Le bien revient
  en `EN_STOCK`.
- **H4-09 — Changement de lieu par PATCH.** Accepté comme correction, sauf transfert
  `SOUMIS` ou `VALIDE` (`BIEN_DANS_TRANSFERT_ACTIF`). Les trois statuts opérationnels
  s'enchaînent librement. Un tri hors liste est refusé (422).
- **H4-10 — Code-barres.** La première valeur est le `codeBien`. Le remplacement est
  `{codeBien}-R{n}` avec n = nombre de codes déjà émis + 1 (le premier remplacement est
  donc `R2`). EAN-13 n'est pas généré. Le lot est plafonné à 1 000 biens et ne traite
  que ceux qui sont dans le périmètre et sans code actif. `findByBarcodeValue` accepte
  `{ ignoreScope }` pour la phase 6.
- **H4-11 — Type de fichier.** `file-type` récent est ESM et ne charge pas dans ce
  projet CommonJS. La détection est locale (`file-signature.ts`) : en-têtes PDF, JPEG,
  PNG, et entrées `word/` ou `xl/` d'une archive ZIP. Un ZIP qui contient les deux est
  refusé.
- **H4-12 — Stockage.** `STORAGE_DIR` est le dossier utilisé ; `STORAGE_LOCAL_PATH` ne
  sert que s'il est vide. Le nom stocké est un UUID v7 et une extension. `documents.chemin`
  reçoit ce nom, jamais un chemin absolu. L'API refuse de démarrer si le dossier n'est
  pas inscriptible, sans citer le chemin dans le message. L'écriture est un fichier
  temporaire puis un renommage. Si l'insertion échoue, le fichier est supprimé.
- **H4-13 — Document sans lien.** Retirer le dernier lien (biens, transferts ou
  campagnes) supprime logiquement la ligne `documents`. Le fichier reste sur le disque :
  une suppression physique immédiate empêcherait de le restaurer et n'est pas demandée
  par la phase.
- **H4-14 — Lecture d'audit.** L'historique et `GET /audit/biens` renvoient l'action, le
  diff, la référence externe et l'utilisateur `{id, nom, prenom}`. L'adresse IP et le
  user-agent sont enregistrés mais non renvoyés. Les libellés des clés étrangères sont
  résolus en une requête par type. Le journal n'est jamais vidé.
- **H4-15 — Jeu de démonstration.** Les 12 biens sont idempotents par `numero_serie`
  `DEMO-0001` … `DEMO-0012`. Ils sont insérés en SQL, sans `journal_audit_biens`, parce
  que le script n'a pas d'acteur HTTP. Les écritures de l'API, elles, passent toutes
  par `AuditService.record` dans la transaction du bien.
- **H4-16 — Plafond d'upload.** Le middleware refuse au-delà de 100 Mo (413 en français).
  La limite métier est `taille_max_upload_mo`, lue à chaque envoi, entre 1 et 100.

## Phase 5 — Transferts

- **H5-01 — Spécification de référence.** `prompt-asset-pro-api.md` fait foi. La copie
  `prompt-asset-pro-api (1).md` est obsolète : elle n'a pas été supprimée, il reste à la
  retirer du dépôt.
- **H5-02 — Service de documents générique.** `DocumentsService.attach` et `detach`
  reçoivent un descripteur de table de liaison (`DOCUMENT_LINKS` : `biens_documents`,
  `transferts_documents`, `campagnes_documents`). Les noms de tables et de colonnes sont des
  constantes du code, jamais une entrée utilisateur. Le service ne connaît plus l'audit :
  les lignes `AJOUT_DOCUMENT` et `RETRAIT_DOCUMENT` sont écrites par `AssetsService`, avec
  le même contenu qu'avant. Un transfert n'écrit pas dans `journal_audit_biens` : la pièce
  d'un transfert fait l'objet d'un journal applicatif structuré (identifiants uniquement).
- **H5-03 — Téléchargement.** `GET /documents/:id/download` accepte aussi un document lié
  uniquement à un transfert, si l'utilisateur a `transferts:read` et voit ce transfert. La
  règle sur les biens est inchangée.
- **H5-04 — Matrice des rôles.** Vérifiée : le catalogue ne change pas et aucune migration
  n'a été ajoutée. `RESPONSABLE_SERVICE` n'a ni `transferts:executer`, ni `delete`, ni
  `restore`, ni `documents:delete` : il ne retire donc pas de pièce, et l'exécution revient
  au gestionnaire du patrimoine ou à l'administrateur.
- **H5-05 — Périmètre du responsable de service.** Il est celui de ses sites
  (`users_sites`), pas celui de son service. Un transfert est visible si le site de la
  destination ou celui d'une source de ligne est dans ce périmètre.
- **H5-06 — Référence d'audit.** Pour l'action `TRANSFERT`, `referenceExterne` contient
  l'identifiant du transfert. L'historique d'un bien le résout en
  `transfert: { id, reference }` par une seule requête par page.
- **H5-07 — Date de la demande.** `date_demande` est fixée à la création du brouillon, pas
  à la soumission.
- **H5-08 — Annulation.** Le motif d'annulation est ajouté à `commentaire_validation`
  sous la forme « Annulation : … », à la suite d'un éventuel commentaire existant.
- **H5-09 — Retour.** Un `RETOUR` exige un emplacement de type `ENTREPOT` (422
  `RETOUR_HORS_ENTREPOT`) et refuse un responsable de destination (422). Il vide le
  responsable du bien.
- **H5-10 — Un bien, un transfert actif.** Seuls les statuts SOUMIS et VALIDE comptent. La
  création et la modification d'un brouillon refusent un bien déjà dans un transfert
  actif ; deux brouillons créés avant toute soumission peuvent en revanche partager un bien.
  La soumission verrouille les biens (`FOR UPDATE`, triés par id) puis contrôle, ce qui rend
  la règle sûre en concurrence : une seule des soumissions simultanées réussit.
- **H5-10 bis — Retrait de pièce.** `DELETE … RETURNING` renvoie `[lignes, nombre]` avec
  TypeORM. L'ancienne `detachFromAsset` testait `length` de ce tableau, toujours égal à 2 :
  retirer un document non lié au bien n'échouait donc pas en 404 et pouvait journaliser un
  retrait fictif. `DocumentsService.detach` lit désormais le nombre de lignes supprimées.
- **H5-11 — Instantané de départ.** L'état source de chaque ligne est enregistré à la
  création et rafraîchi à la soumission. À l'exécution, toute différence avec l'état actuel
  du bien bloque le transfert (409 `BIEN_MODIFIE_DEPUIS_LA_DEMANDE`, champs en détails).
- **H5-12 — Exécution.** Un bien supprimé depuis la demande répond 409 `BIEN_INDISPONIBLE`
  (la restauration d'un transfert dont un bien a disparu aussi). L'exécuteur n'a pas besoin
  de voir le site de destination : seule son existence est contrôlée. Une ligne d'audit est
  écrite pour chaque bien, avec les seuls champs modifiés.
- **H5-13 — Campagnes.** Le contrôle compare les emplacements source et destination aux
  périmètres des campagnes `EN_COURS`. L'avertissement est journalisé après validation de
  la transaction, jamais bloquant.
- **H5-14 — Suppression.** `DELETE` n'exige pas `version` ; seuls BROUILLON, REJETE et
  ANNULE sont supprimables. Les pièces ne peuvent plus être retirées d'un transfert EXECUTE
  ou ANNULE, et rien ne peut y être joint s'il est ANNULE.
- **H5-15 — Tests.** Les suites e2e écrivent leurs fichiers dans un dossier temporaire
  (`STORAGE_DIR`) créé par `test/global-setup.ts` et supprimé par `test/global-teardown.ts`.
  `resetSecurityData` vide d'abord les tables de transferts et de campagnes, dont les clés
  étrangères vers les utilisateurs sont en `RESTRICT`.

## Phase 6 — Campagnes d'inventaire

- **H6-01 — Spécification de référence.** `prompt-phase-6-asset-pro.md` et
  `prompt-asset-pro-api.md` font foi. La copie `prompt-asset-pro-api (1).md` est toujours
  obsolète et n'a pas été supprimée.
- **H6-02 — Migration `InventoryGapTracking`.** Les tables de campagnes existaient déjà
  (phase 1). Il manquait de quoi suivre le traitement d'un écart : la septième migration
  ajoute à `campagnes_inventaire_lignes` `ecart_valide_le`, `ecart_applique_le`,
  `ecart_applique_par` et `ecart_applique_commentaire`, deux index partiels et deux clés
  étrangères. Elle est réversible ; les migrations déjà livrées n'ont pas été modifiées.
- **H6-03 — Code et séquence.** `INV-{ANNÉE}-{3 chiffres}` via `nextSequenceValue` (clé
  `INV-{ANNÉE}`), dans la transaction d'insertion. Au-delà de 999, le numéro s'élargit
  (`INV-2026-1000`) au lieu d'échouer.
- **H6-04 — Verrous.** Les écritures sur l'en-tête prennent la campagne `FOR UPDATE`. Les
  scans et le traitement des écarts la prennent `FOR SHARE` : ils s'exécutent en parallèle
  entre eux mais jamais pendant un démarrage, une clôture ou une annulation. Les lignes sont
  verrouillées `FOR UPDATE OF l` et les biens `FOR UPDATE ORDER BY id`, pour exclure les
  interblocages.
- **H6-05 — Génération des lignes.** Une seule requête `INSERT … SELECT DISTINCT` crée une
  ligne `A_VERIFIER` par bien non supprimé du périmètre au statut `EN_STOCK`, `EN_SERVICE` ou
  `EN_MAINTENANCE`. Un bien présent dans plusieurs éléments du périmètre n'a qu'une ligne.
  Conséquence : le premier scan d'un bien connu met à jour une ligne existante ; seules les
  lignes `SURPLUS` sont réellement créées par un scan (la réponse ne porte donc pas de
  drapeau « créée »).
- **H6-06 — Idempotence des scans.** Un scan est un `INSERT … ON CONFLICT DO UPDATE` sur
  `(campagne_id, bien_id)`, ou sur `(campagne_id, code_scanne)` pour un code inconnu. Rescanner
  remplace le constat. Un résultat modifié annule la validation de l'écart
  (`ecart_valide`, `_par`, `_le`) ; un résultat identique la conserve. Une ligne dont l'écart a
  été appliqué n'est plus modifiable (409 `ECART_DEJA_APPLIQUE`).
- **H6-07 — Référence du constat.** Le statut d'une ligne compare l'emplacement constaté à
  l'emplacement **actuel** du bien, pas à l'emplacement théorique du démarrage : un transfert
  exécuté pendant la campagne ne crée pas de faux `DEPLACE`. L'emplacement théorique reste
  consultable sur la ligne.
- **H6-08 — Codes non résolus.** Un code qui ne correspond à aucun bien visible pour
  l'agent (inconnu, ou bien hors de ses sites) produit un `SURPLUS` portant `code_scanne`,
  sans fuite d'information sur l'existence du bien. Un code désactivé ou un bien sorti du
  parc reste reconnu, mais la réponse porte un avertissement (`CODE_BARRE_DESACTIVE`,
  `BIEN_SORTI`) ; à l'application, un bien sorti est ignoré. Un emplacement constaté
  invisible pour l'agent répond 404 `EMPLACEMENT_INTROUVABLE`.
- **H6-09 — Droit de scanner sans restriction.** Sont non restreints par zone : un
  administrateur et le titulaire de `campagnes-inventaire:update`. Les autres doivent être
  affectés à la campagne ; un agent affecté à une zone ne scanne que dans cette zone (403
  `ZONE_NON_AFFECTEE`) ; un superviseur ou un agent sans zone n'est pas limité par zone.
- **H6-10 — Visibilité.** Une campagne est visible pour un administrateur, son créateur,
  un agent affecté, ou tout utilisateur dont les sites contiennent un site du périmètre ;
  sinon 404. Les écritures exigent en plus que chaque site du périmètre soit dans les sites
  de l'utilisateur. Un agent affecté dont le site n'est pas dans `users_sites` voit donc la
  campagne mais ne peut scanner dans un emplacement de ce site (404 `EMPLACEMENT_INTROUVABLE`).
- **H6-11 — Agents.** Un agent doit être un utilisateur actif disposant de
  `campagnes-inventaire:scanner` (422 `AGENT_SANS_DROIT_DE_SCAN`) et sa zone doit appartenir
  au périmètre (422 `ZONE_HORS_PERIMETRE`). Remplacer les périmètres recontrôle les zones des
  agents déjà affectés. Un même couple (agent, zone) n'est pas accepté deux fois.
- **H6-12 — Version.** `PUT /perimetres` et `PUT /agents` incrémentent `version` : un client
  doit relire l'en-tête avant l'action suivante (409 `CONFLIT_VERSION` sinon).
- **H6-13 — Annulation.** Le motif est ajouté à la description sous la forme
  « Annulation : … », sans nouvelle colonne.
- **H6-14 — Clôture.** Sans `forcer`, des lignes `A_VERIFIER` bloquent la clôture (409
  `LIGNES_A_VERIFIER`). Avec `forcer` et le droit `forcer-cloture`, elles deviennent
  `NON_TROUVE` en une seule requête, avec l'en-tête et la date de clôture, atomiquement.
  Les écarts restent validables et applicables après la clôture.
- **H6-15 — Application des écarts.** Seuls `DEPLACE` et `ETAT_DIFFERENT` modifient un bien ;
  `NON_TROUVE` et `SURPLUS` sont des constats sans effet. Chaque bien est relu verrouillé :
  un bien sorti, supprimé ou transféré depuis la validation est ignoré (`ignorees`) sans
  bloquer les autres. `appliquees` ne compte que les biens réellement modifiés ; `sansEffet`
  compte les autres lignes (écart sans effet ou bien déjà aligné). Les écritures sur `biens_immos`
  passent par `AuditService.record` (action `INVENTAIRE`, `referenceExterne` = identifiant de la
  campagne, seuls les champs modifiés) dans la même transaction : un échec annule biens, journal
  et lignes. Aucun audit n'est écrit à chaque scan.
- **H6-16 — Codes de réponse.** `valider` et `appliquer` répondent 200 (ils ne créent
  rien) ; les autres actions répondent 201. Le plafond du lot (200) est contrôlé dans le
  service et répond 422 `LOT_TROP_VOLUMINEUX` : une erreur de validation du corps répond 400.
  Dans un lot, chaque scan est traité à part et un refus individuel ne bloque pas les autres.
- **H6-17 — Photos.** Elles sont limitées à JPEG et PNG (le service de documents n'accepte pas
  WebP), contrôlées par signature, et rattachées à la campagne comme pièce `PHOTO`. Le
  téléchargement `GET /documents/:id/download` accepte aussi les pièces de campagne et les
  photos de scan, sous réserve de `campagnes-inventaire:read` et de la visibilité de la
  campagne. Les pièces d'une campagne clôturée ou annulée ne peuvent plus être retirées, et la
  photo d'une ligne ne peut pas l'être (409 `DOCUMENT_UTILISE`).
- **H6-18 — Historique d'un bien.** `GET /biens/:id/historique` ajoute `campagne:
{ id, code } | null`, résolu par une seule requête par page (comme `transfert`).
- **H6-19 — Rôles.** Le catalogue des permissions et la matrice des rôles n'ont pas changé :
  les droits `campagnes-inventaire:*` existaient déjà, `forcer-cloture` étant réservé à
  l'administrateur et au gestionnaire du patrimoine. Aucun changement du seed.
- **H6-20 — Hors périmètre.** Pas d'amortissement, pas d'import ni d'export, pas de rapport
  Excel `GET /:id/rapport` (phase 8). Les valeurs inconnues d'un tri répondent 422.
- **H6-21 — Vérifications.** Aucune installation de Docker : `docker compose` n'a pas été
  exécuté. Les migrations ont été appliquées sur la base de développement
  (`migration:run`, puis `migration:check` sans écart). Le cycle `run → revert → run` est
  exercé par `test/migrations.e2e-spec.ts` sur la base de test `asset_pro_test`, jamais sur la
  base de développement. Le scénario HTTP de bout en bout a tourné sur le build compilé
  contre la base de test, avec un mot de passe administrateur aléatoire passé par
  l'environnement du processus (aucun fichier `.env` lu ni affiché) et des limites de débit
  relevées pour l'occasion.

## Phase 7 — Amortissements

- **H7-01 — Spécification de référence.** `prompt-phase-7-asset-pro.md` et
  `prompt-asset-pro-api.md` (sections 4.9, 6.7 et 7.4) font foi. La copie
  `prompt-asset-pro-api (1).md` est toujours obsolète et n'a pas été supprimée.
- **H7-02 — Aucune migration.** `amortissements_biens` (phase 1) porte déjà tout le nécessaire :
  clé unique partielle `(bien_id, exercice) WHERE deleted_at IS NULL`, colonne `verrouille`,
  montants `numeric(18,2)`. Les migrations livrées n'ont pas été modifiées et aucune n'a été
  ajoutée ; `migration:check` ne signale aucun écart.
- **H7-03 — Codes de réponse.** `POST /amortissements/calculer` et
  `POST /amortissements/exercices/:exercice/verrouiller` répondent 200 (ils ne créent pas de
  ressource adressable), comme `valider` et `appliquer` en phase 6.
- **H7-04 — Moteur.** `src/common/depreciation/` ne dépend ni de TypeORM ni de Nest. Tout le
  calcul passe par une copie de `decimal.js` (précision 40, `ROUND_HALF_UP`) ; un test vérifie
  l'absence de `Number(`, `parseFloat` et `toNumber` dans le moteur. Les dates sont
  manipulées en entiers UTC (aucun fuseau). Les montants sont arrondis au centime à chaque
  période et la dernière dotation absorbe l'écart : somme des dotations = base amortissable.
- **H7-05 — Début et durée.** L'amortissement débute à la date de mise en service, à défaut
  à la date d'acquisition. La durée est `dureeAmortissementMois` du bien, à défaut
  `1200 ÷ taux` arrondi au mois (20 % → 60 mois). Une durée absente, nulle ou supérieure à
  1200 mois donne `DONNEES_INCOMPLETES` ; un mode `NON_AMORTISSABLE` donne `NON_AMORTISSABLE`.
- **H7-06 — Prorata.** `MOIS` : le mois de mise en service compte en entier (mise en service
  le 15/04 → 9 mois la première année). `JOUR` : la première période vaut le nombre de jours
  restants rapporté aux jours de l'année (365 ou 366). Les périodes suivantes sont des années
  civiles pleines ; la dernière se termine à la fin de la durée ou à la date de sortie.
- **H7-07 — Dégressif.** Taux = taux linéaire × coefficient de la tranche (réglage
  `coefficients_degressifs`), sur la valeur nette comptable de début de période, avec bascule
  en linéaire dès que celui-ci est plus avantageux. Une durée inférieure à la première
  tranche (moins de 3 ans) reçoit le coefficient 1 : le plan est alors identique au linéaire.
  Tranches invalides (clé mal formée, chevauchement, coefficient hors de 1 à 10) : 422
  `PARAMETRE_INVALIDE`.
- **H7-08 — Sortie et valeur résiduelle.** Un bien sorti est amorti jusqu'à sa date de sortie
  incluse : en prorata `MOIS`, le mois de la sortie compte en entier ; en prorata `JOUR`, le
  jour de la sortie est le dernier jour amorti. Les exercices suivants n'ont pas de ligne
  (`SORTI`). La valeur résiduelle est retranchée de la base : la valeur nette comptable finale
  vaut la résiduelle.
- **H7-09 — Montants et devises.** Les montants des réponses sont des nombres JSON
  (`moneyToNumber`), les instantanés d'audit gardent les chaînes exactes. Les totaux additionnent
  les montants bruts : les devises ne sont pas converties.
- **H7-10 — Simulation.** Elle exécute exactement le même calcul que l'exécution, en lecture
  seule : aucune ligne, aucun audit, aucun verrou. `amortissements:calculer` est exigé même
  pour elle. Un exercice entièrement verrouillé se simule normalement (`verrouilles` indique le
  nombre de lignes figées).
- **H7-11 — Exécution.** Transaction unique et `pg_advisory_xact_lock` par exercice (clé
  `hashtext('asset-pro:amortissements:<exercice>')`). Écriture par lots de 500 biens :
  `INSERT … ON CONFLICT (bien_id, exercice) WHERE deleted_at IS NULL DO UPDATE … WHERE NOT
verrouille`, donc une ligne verrouillée n'est jamais modifiée, même en cas de course avec le
  verrouillage. Le nombre de requêtes dépend du nombre de lots (4 à 5 par lot), pas du nombre
  de biens.
- **H7-12 — Lignes obsolètes.** Une ligne non verrouillée dont le bien n'a plus de raison d'être
  amorti (devenu non amortissable, sorti avant l'exercice, données incomplètes, totalement
  amorti) est supprimée physiquement (`DELETE`), journalisée (niveau warn) et auditée
  (avant = instantané, après = `null`). Une ligne verrouillée dans ce cas reste intacte et
  compte dans `verrouilles`. Les lignes d'un bien supprimé logiquement ne sont pas parcourues :
  le calcul ne les modifie pas.
- **H7-13 — Exercice partiellement verrouillé.** Les biens sans ligne peuvent encore recevoir
  une ligne (bien créé après le verrouillage, par exemple). Le 409 `EXERCICE_VERROUILLE` n'est
  rendu que si au moins une ligne est verrouillée et que rien ne peut être créé, modifié ni
  supprimé.
- **H7-14 — Verrouillage.** Un administrateur verrouille tout. Un autre utilisateur ne verrouille
  que si ses sites couvrent chaque ligne de l'exercice (403 `PERIMETRE_INSUFFISANT` sinon) : c'est
  un affinement de la consigne « réservé aux utilisateurs sans restriction », qui laisserait un
  gestionnaire multi-sites sans moyen de clore un exercice dont il maîtrise tout le périmètre.
  Un exercice sans ligne répond 422 `EXERCICE_VIDE`. Il n'existe aucun déverrouillage par
  l'API : il se fait en base, par un administrateur de base de données. Le verrouillage prend le
  même verrou consultatif que le calcul, il ne s'entrelace donc pas avec lui.
- **H7-15 — Audit.** Une entrée `AMORTISSEMENT` par bien créé, modifié ou supprimé
  (`AuditService.recordMany`, insertion groupée), avec les seuls champs modifiés. Les calculs
  identiques n'écrivent rien. Un échec du journal annule toute la transaction.
- **H7-16 — Réponse de calcul.** En plus des compteurs demandés : `supprimes`,
  `nombreIgnores`, `ignoresTronque` (la liste `ignores` est limitée à 1000 éléments) et
  `lignes` (200 au plus, `tronque`) avec l'`action` de chaque bien.
- **H7-17 — Plan.** `GET /biens/:id/plan-amortissement` exige `amortissements:read` et
  `biens:read`. Il renvoie le plan calculé jusqu'à la fin de l'amortissement et marque
  chaque exercice `ENREGISTRE`, `VERROUILLE` ou `PREVISIONNEL`, avec `ecart` quand la ligne
  enregistrée diffère du calcul actuel. Une ligne enregistrée hors du plan courant est tout de
  même listée. Bien non amortissable : 422 `BIEN_NON_AMORTISSABLE` ; données manquantes : 422
  `DONNEES_INCOMPLETES` ; hors périmètre : 404.
- **H7-18 — Liste.** Deux requêtes SQL quel que soit le volume : une pour les totaux et les
  ventilations (`parCategorie`, `parCentreCout` avec « Sans centre de coûts »), une pour la page.
  Les totaux portent sur tout l'ensemble filtré.
- **H7-19 — Périmètre.** Le filtre de sites est appliqué en SQL (`s.id = ANY(...)`, ou `1 = 0`
  sans site). Un bien hors périmètre n'est jamais divulgué : `BIEN_INTROUVABLE` au calcul,
  404 pour le plan.
- **H7-20 — Rôles.** Le catalogue des permissions et la matrice des rôles n'ont pas changé : les
  droits `amortissements:*` existaient déjà ; l'agent d'inventaire n'y a pas accès. Aucun
  changement du seed.
- **H7-21 — Mesure de performance.** `npm run perf:amortissements` crée une base jetable
  (`asset_pro_perf_<hex>`) sur le serveur local, y insère 10 000 biens (dont environ 12 % non
  calculables), mesure, vérifie l'absence de doublon puis supprime la base. Résultat sur la
  machine de développement : simulation 2,2 s (43 requêtes), exécution 5,9 s (84 requêtes,
  8 790 lignes et autant d'entrées d'audit), recalcul identique 1,4 s (44 requêtes, aucune
  écriture), liste avec totaux 0,3 s (2 requêtes), plan d'un bien 3 ms. Une première mesure,
  prise pendant que d'autres traitements tournaient, avait donné des durées jusqu'à six fois
  plus longues pour le même nombre de requêtes : la mesure dépend de la charge de la machine.
- **H7-22 — Hors périmètre.** Pas d'import ni d'export Excel (phase 8), pas de Swagger, aucune
  écriture dans `biens_immos`.
- **H7-23 — Vérifications.** Aucune installation de Docker : `docker compose` n'a pas été exécuté.
  Les migrations ont été relues sur la base de développement (`migration:run`, `migration:show`,
  `migration:check` sans écart) ; le cycle `run → revert → run` a été exécuté sur
  `asset_pro_test` uniquement, et `test/migrations.e2e-spec.ts` l'exerce aussi. Les seeds
  `seed` et `seed:demo` ont été lancés deux fois chacun (aucune insertion à la seconde passe).
  Le scénario HTTP de bout en bout a tourné sur le build compilé contre une base jetable
  (supprimée ensuite), avec quatre comptes (gestionnaire de deux sites, responsable et auditeur
  du site A, gestionnaire d'un autre site), un mot de passe administrateur aléatoire passé par
  l'environnement du processus et des limites de débit relevées : aucune fuite de chemin, de
  jeton ou de condensat dans les réponses ni dans le journal du serveur.

## Phase 8 — Import / export Excel

- **H8-01 — Spécification de référence.** Aucun fichier de prompt n'existe pour la phase 8 :
  le périmètre vient de la section 6.8 de `prompt-asset-pro-api.md` ; les règles que la
  section ne fixe pas (limites, permissions, vérifications) sont celles de H8-02 à H8-24.
- **H8-02 — Aucune migration.** `import_jobs` existe depuis la migration initiale et correspond
  à l'entité (`migration:check` sans écart sur la base de développement et sur `asset_pro_test`).
  Le catalogue des permissions n'a pas changé : `import-export:importer` et
  `import-export:exporter` existaient déjà.
- **H8-03 — Dépendances.** `exceljs` (écriture des classeurs, lecture du modèle dans les tests)
  et `saxes` (analyseur XML SAX, déjà utilisé par `exceljs`). `npm audit --omit=dev` signale
  `uuid < 11.1.1` via `exceljs` : la faille ne concerne que `v3`, `v5` et `v6` appelées avec un
  tampon, ce que `exceljs` n'utilise pas (il n'appelle que `v4` sans tampon). Les autres alertes
  (`typeorm` → `glob` et `minimatch`, `nodemailer`) préexistent à cette phase.
- **H8-04 — Lecteur de classeur maison.** Le lecteur en flux d'`exceljs` ne lit pas
  `workbook.xml` sous Node 24 (`Cannot read properties of undefined (reading 'sheets')`, avec
  les entrées Readable, PassThrough et fichier). L'import utilise donc
  `xlsx/xlsx-sheet-reader.ts` : lecture de l'annuaire central du ZIP, décompression par
  `zlib.createInflateRaw`, analyse SAX de la feuille. Seules les chaînes partagées et les styles
  de dates sont gardés en mémoire ; les lignes sont rendues au fur et à mesure (la lecture du
  bloc suivant attend que le consommateur ait pris les lignes du précédent). Les exports
  restent écrits par `exceljs` (`WorkbookWriter`, qui fonctionne).
- **H8-05 — Archive piégée.** Avant toute lecture, `assertSafeXlsxArchive` lit l'annuaire central
  (100 entrées au plus ; ZIP64, entrées chiffrées et méthodes inconnues refusés ; `[Content_Types].xml`
  et `xl/workbook.xml` obligatoires) puis décompresse réellement chaque entrée contre un budget
  (64 Mio par entrée, 128 Mio au total) : les tailles déclarées ne sont pas crues. Une archive
  refusée répond 422 `FICHIER_INVALIDE`.
- **H8-06 — Contrat du fichier.** Feuille `Biens`, ligne 1 = en-têtes techniques du modèle
  (insensibles à la casse, aux accents et à `*` final). Une colonne inconnue (`COLONNES_INCONNUES`),
  en double (`COLONNES_EN_DOUBLE`) ou une colonne obligatoire absente (`COLONNES_MANQUANTES`)
  refuse le fichier entier. Le code du bien n'est pas une colonne : il est toujours généré.
  Les lignes entièrement vides sont ignorées ; au plus 10 000 lignes de données
  (`TROP_DE_LIGNES`), 200 000 lignes parcourues (`FICHIER_TROP_LONG`) ; une feuille sans donnée
  répond `AUCUNE_LIGNE`. Les formules sont lues par leur résultat enregistré ; une formule sans
  résultat est une erreur de cellule.
- **H8-07 — Emplacements.** Un code d'emplacement n'est unique que dans sa zone : la ligne
  désigne l'emplacement par quatre codes (`site`, `localisation`, `zone`, `emplacement`), résolus
  sans tenir compte de la casse. Un emplacement hors du périmètre de sites de l'utilisateur est
  traité comme inconnu (« introuvable »), sans divulguer son existence.
- **H8-08 — Règles par ligne.** Les mêmes règles que la création unitaire (`POST /biens`) :
  statut initial `EN_STOCK` (défaut) ou `EN_SERVICE`, état `BON` par défaut, valeur résiduelle
  au plus égale à la valeur d'acquisition, pas de date d'acquisition future, mise en service et
  fin de garantie non antérieures à l'acquisition, devise sur trois lettres (à défaut, le
  paramètre `devise_defaut`), amortissement hérité de la catégorie (`resolveDepreciation`, forcé
  à `NON_AMORTISSABLE` pour une catégorie non amortissable). Les montants sont lus avec
  `decimal.js` (deux décimales au plus). Les dates sont `AAAA-MM-JJ`, `JJ/MM/AAAA` ou une cellule
  de type date (le jour calendaire, sans décalage de fuseau).
- **H8-09 — Doublons.** Le couple (marque, numéro de série) doit rester unique : refusé s'il
  existe déjà en base (biens non supprimés) ou plus haut dans le fichier (le message cite la
  ligne). Une ligne en erreur ne réserve pas son numéro de série.
- **H8-10 — Modes.** `mode` est obligatoire (`SIMULATION` ou `EXECUTION`, 422 sinon) ; `partiel`
  (défaut `false`) et `genererCodesBarres` (défaut `true`) acceptent `true`/`false`, `1`/`0`,
  `oui`/`non`. La simulation exécute le même calcul que l'exécution, en lecture seule, et
  rapporte ce qu'une exécution partielle ferait. Statuts de job : `TERMINE` (aucune erreur),
  `PARTIEL` (erreurs mais des lignes valides), `ECHEC` (aucune ligne valide, ou erreurs sans
  `partiel`). Une exécution refusée rend 201 avec le job en `ECHEC` ; les erreurs de fichier
  rendent 422 (H8-12).
- **H8-11 — Exécution.** Une transaction unique, sous un verrou consultatif global
  (`pg_advisory_xact_lock(hashtext('asset-pro:import-export:biens'))`) : deux imports se
  suivent, ils ne se mélangent pas. Les références et les doublons sont chargés par lots
  (`unnest`, aucune requête par ligne). Les codes sont réservés par plage : une requête par clé de
  séquence (préfixe, site, année), clés triées pour éviter les blocages, attribuées dans
  l'ordre du fichier (`reserveSequenceRange`). Insertions par lots de 500 (biens, codes-barres,
  audit). Une collision d'unicité tardive (`23505`, bien créé en parallèle hors import) annule
  tout et clôt le job en `ECHEC` avec un message neutre.
- **H8-12 — Erreurs de fichier.** `POST /import-export/biens/importer` répond 422 avec
  `details.code` (`FICHIER_INVALIDE`, `FICHIER_ILLISIBLE`, `COLONNES_*`, `FEUILLE_INTROUVABLE`,
  `FEUILLE_VIDE`, `AUCUNE_LIGNE`, `TROP_DE_LIGNES`, `FICHIER_TROP_LONG`) et `details.jobId` : le
  job est créé avant la lecture, dans sa propre transaction, donc conservé en `ECHEC` avec une
  erreur de ligne 0. Un fichier plus grand que `taille_max_upload_mo` (20 Mo par défaut) répond
  413 avant la création du job ; `multer` plafonne en plus à 100 Mio en mémoire.
- **H8-13 — Rapport d'erreurs.** `rapportErreurs` liste `{ ligne, colonne, message }` pour les
  1 000 premières lignes en erreur (toutes les erreurs de ces lignes) ; `lignesErreur` compte
  toutes les lignes en erreur et `rapportTronque` vaut `true` au-delà. Les messages ne
  contiennent ni chemin, ni identifiant interne, ni valeur secrète. Le nom de fichier du job est
  réduit au nom de base, sans caractère de contrôle, 255 caractères au plus.
- **H8-14 — Audit.** Une entrée `IMPORT` par bien créé (`avant` vide, `après` = instantané du bien
  partagé avec la création unitaire, plus `codeBarreActif`), écrite dans la même transaction par
  `AuditService.recordMany` ; `reference_externe` = identifiant du job. Les simulations
  n'écrivent aucune entrée.
- **H8-15 — Job.** `GET /import-export/jobs/:id` : visible par son lanceur et par un utilisateur
  sans restriction de sites (administrateur) ; 404 pour les autres (existence non divulguée),
  400 pour un identifiant invalide. La vue ne contient que des données du job.
- **H8-16 — Permissions.** `importer` : modèle, import, suivi. `exporter` ne suffit pas pour un
  export : il faut aussi la permission de lecture de la ressource (`biens:read`,
  `amortissements:read`, `transferts:read`, `campagnes-inventaire:read`). Le gestionnaire du
  patrimoine et l'administrateur importent et exportent ; le responsable de service et
  l'auditeur exportent seulement ; l'agent d'inventaire n'a aucun droit sur ce module.
- **H8-17 — Périmètre des exports.** Les mêmes clauses SQL que les lectures (`assets-sql.ts`
  partagé avec `GET /biens`, `depreciation-sql.ts` partagé avec `GET /amortissements`). Transfert
  et campagne passent par les services de lecture existants (404 hors périmètre). Le modèle
  d'import ne liste que les sites accessibles à l'utilisateur et leurs emplacements.
- **H8-18 — Export des biens.** Mêmes filtres que la liste (pas de pagination ni de tri
  demandé : trié par code du bien, pagination par clé sur `code_bien`, 1 000 lignes par
  requête). Colonnes : code et code-barres, désignation, catégorie et famille, site à
  emplacement avec leurs libellés, service, centre de coûts, fournisseur, marque, modèle, série,
  facture, bon de commande, état, statut, dates, montants, devise, paramètres d'amortissement,
  sortie. Les montants sont des cellules numériques au format `#,##0.00`, les dates des cellules
  de type date (`yyyy-mm-dd`) : un texte commençant par `=`, `+`, `-` ou `@` reste du texte
  (aucune formule n'est écrite).
- **H8-19 — Export des amortissements.** `exercice` obligatoire (1900 à 2999) ; filtres `siteId`,
  `categorieId`, `centreCoutId`, `verrouille`. Feuille `Amortissements` (une ligne par bien) et
  feuille `Totaux` (général, par catégorie et par centre de coûts) ; les lignes supprimées
  logiquement sont exclues.
- **H8-20 — Export d'un transfert.** Feuille `Bon de transfert` (référence, type, statut, motif,
  services, destination, demandeur, valideur, dates, nombre de biens) et feuille `Biens` (une
  ligne par bien avec source, service et responsable de départ, état au départ, observation).
- **H8-21 — Rapport d'inventaire.** Feuilles `Synthèse` (campagne, statut, dates, responsable,
  périmètre, agents, avancement, lignes par statut), `Lignes` (toutes les lignes) et `Écarts`
  (lignes en écart). Les lignes sont lues par clé (`linesAfter`) et jamais en mémoire.
  La route est servie par `CampaignReportController` dans le module d'import / export (et non
  dans celui des campagnes) pour garder le code Excel au même endroit sans cycle de modules.
- **H8-22 — Volume et flux.** Les exports sont produits en flux (`WorkbookWriter` sur
  `PassThrough`) : la mémoire ne dépend pas du nombre de lignes, un client qui part arrête la
  production, un échec en cours d'écriture coupe la connexion et est journalisé. Toutes les
  vérifications qui peuvent échouer en HTTP sont faites avant le premier octet. Au-delà de
  100 000 lignes par feuille : 422 `EXPORT_TROP_VOLUMINEUX` avec le total et la limite.
- **H8-23 — Mesure de performance.** `npm run perf:import-export` crée une base jetable
  (`asset_pro_perf_<hex>`), importe un fichier de 10 000 lignes (0,42 Mo), mesure puis supprime la
  base ; une commande `ANALYZE` suit le chargement, comme l'autovacuum sur une base réelle (sans
  statistiques, l'export des biens prenait 8,4 s au lieu de 2,8 s). Résultat sur la machine de
  développement : simulation 0,7 s (8 requêtes, 192 ms en base), exécution 14,5 s (70 requêtes,
  dont 10,7 s en base : 10 000 biens, codes-barres et entrées d'audit, soit environ 700 lignes
  par seconde), réimport du même fichier refusé en 0,5 s (10 000 doublons, 1 000 erreurs
  rapportées, rien d'écrit), export des biens 2,8 s (12 requêtes, 1,07 Mo), export des
  amortissements 3,4 s (10 000 lignes, 12 requêtes, 0,79 Mo). La mémoire en pointe reste
  modeste (environ 10 Mo en simulation, 110 Mo en exécution, 0 à 13 Mo en export). Les durées
  dépendent de la charge de la machine.
- **H8-24 — Vérifications.** Aucune installation de Docker : `docker compose` n'a pas été
  exécuté. Aucune migration nouvelle : `migration:check` sans écart sur la base de développement
  et sur `asset_pro_test`, le cycle `run → revert → run` a été exécuté sur `asset_pro_test`
  uniquement (jamais de `revert` sur la base de développement), `seed` et `seed:demo` deux fois
  chacun (aucune insertion à la seconde passe). Tests : 49 suites et 516 tests unitaires (lecteur
  de classeur, garde d'archive, cellules, analyse et résolution des lignes), 13 suites et 146
  tests e2e dont `test/import-export.e2e-spec.ts` (11 tests : modèle, fichiers refusés,
  simulation puis exécution, mode partiel, périmètre, concurrence de deux imports, quatre
  exports). Scénario HTTP de bout en bout sur le build compilé contre `asset_pro_test`, avec cinq
  comptes (administrateur, gestionnaire du site A, gestionnaire du site B, auditeur et agent du
  site A), stockage temporaire, mot de passe administrateur aléatoire passé par l'environnement
  du processus et limites de débit relevées : 27 contrôles sur 27, aucune fuite de chemin, de
  jeton ou de condensat dans les réponses ni dans le contenu des fichiers ; les données et le
  stockage ont été nettoyés ensuite.
- **H8-25 — Hors périmètre.** Pas d'import d'autres entités que les biens, pas de mise à jour de
  biens existants par import, pas de CSV, pas de Swagger, pas de traitement asynchrone (l'import
  est synchrone : 10 000 lignes tiennent en quelques secondes), pas de téléchargement du fichier
  importé après coup (il n'est pas conservé).

## Phase 9 — Durcissement

- **H9-01 — Spécification de référence.** Aucun fichier de prompt n'existe pour la phase 9. Le
  périmètre est le point 9 de la section 11 et les critères de la section 12 de
  `prompt-asset-pro-api.md` : tests, performance, sécurité, README complet. Aucune route métier
  nouvelle.
- **H9-02 — Aucune migration.** `@Exclude()` sur les condensats (H9-05) ne change pas le schéma.
  `migration:check` ne montre aucun écart sur `asset_pro` ni sur `asset_pro_test`. Pas de
  `migration:revert` sur la base de développement. Le cycle run → revert → run reste celui de
  `test/migrations.e2e-spec.ts`, sur une base vide dédiée.
- **H9-03 — Docker : migrations puis seed.** Le service `migrate` exécute
  `dist/database/run-migrate-and-seed.js` : migrations en attente, puis le seed idempotent. Un
  mot de passe administrateur vide fait échouer le premier démarrage (le compte n'est pas créé
  avec un secret par défaut). Les passages suivants ne réécrivent ni le mot de passe ni les
  paramètres. `npm run migration:run` reste limité aux migrations. Docker n'est pas installé sur
  la machine de développement : `docker compose` n'a pas été exécuté.
- **H9-04 — Inventaire des routes.** `route-protection.spec.ts` charge chaque contrôleur et
  vérifie que seules `GET /api/health` et cinq routes `/auth` (login, refresh, logout,
  forgot-password, reset-password) sont publiques ; que `/auth/me` et `/auth/change-password`
  exigent un jeton sans permission de ressource ; que toute autre route déclare au moins une
  permission présente dans le catalogue ; que le débit strict s'applique à `/auth` sauf
  `/auth/me` ; et que la sonde est exemptée. Une route ajoutée sans permission fait échouer le
  test.
- **H9-05 — Condensats exclus de la sérialisation.** `motDePasseHash` (déjà `select: false`),
  `RefreshToken.tokenHash` et `PasswordResetToken.tokenHash` portent `@Exclude()`. Les réponses
  passent déjà par des DTO ; c'est un second verrou si une entité était renvoyée telle quelle.
- **H9-06 — Couverture.** La cible de 70 % de la section 9 porte sur les règles métier pures,
  pas sur chaque service Nest (ceux-ci sont exercés par les tests e2e : 19 % de lignes en
  unitaire). `npm run test:cov` refuse de passer sous 70 % d'instructions, de branches, de
  fonctions et de lignes dans `src/common/assets`, `campaigns`, `depreciation` et `transfers`.
  Mesure de cette phase : ces quatre dossiers ensemble, 85,7 % de lignes et 81,9 % de fonctions
  (amortissements 98 %, campagnes 91 %, biens 89 %, transferts 88 %). L'ensemble de `src/` est à
  46 % de lignes : le reste est couvert par les 146 tests e2e.
- **H9-07 — `npm audit --omit=dev`.** 6 alertes (5 modérées, 1 haute). `typeorm` dépend de
  `glob` / `minimatch` (correctif proposé : TypeORM 1.1, inutilisable). `exceljs` embarque
  `uuid` < 11.1.1 : la faille ne concerne que `v3`, `v5` et `v6` avec un tampon, ce qu'`exceljs`
  n'appelle pas. `nodemailer` 7 est signalé jusqu'à la version 10.1.3 ; le correctif est
  `nodemailer@10`, une rupture majeure. L'API ne l'utilise que pour `createTransport` et
  `sendMail` vers un destinataire validé, avec un hôte fixé par la configuration : pas de mise à
  jour forcée dans cette phase.
- **H9-08 — Contrôle HTTP du build.** `npm run check:security` démarre `dist/main.js` contre
  `asset_pro_test` (refusé si le nom de base ne finit pas par `_test`), avec trois comptes
  temporaires (gestionnaire, auditeur, agent) supprimés ensuite. 15 contrôles sur 15 : en-têtes
  helmet, 401 anonyme, 400 de login incomplet, CORS, 403 par rôle, rotation et réutilisation du
  refresh token, aucune fuite de secret, de condensat ou de chemin dans les réponses ni dans le
  journal. Aucun compte `phase9-` ne reste en base.
- **H9-09 — README.** L'en-tête indiquait encore « phase 4 ». Il décrit maintenant les phases 1
  à 9, le seed inclus dans `docker compose up`, les suites e2e manquantes, le contrôle de
  sécurité et le seuil de couverture. Exemples ajoutés pour l'export d'un transfert et le
  rapport d'inventaire.
- **H9-10 — Performances.** Aucun code de liste, de calcul ou d'export n'a changé. Les mesures
  de référence restent celles des phases précédentes (`npm run perf:biens`,
  `perf:amortissements`, `perf:import-export`), non relancées ici.
- **H9-11 — Vérifications.** `lint`, `typecheck` et `prettier --check src test scripts` passent.
  Tests unitaires : 52 suites, 524 tests. Tests e2e : 13 suites, 146 tests. `seed` et
  `seed:demo` deux fois chacun sur `asset_pro` : 0 création, administrateur déjà présent, 0
  insertion de démonstration au second passage comme au premier.
- **H9-12 — Hors périmètre.** Pas de nouvelle fonction métier, pas de Swagger, pas de Redis pour
  le débit, pas de montée de `nodemailer` ni de `typeorm` pour faire taire l'audit.
