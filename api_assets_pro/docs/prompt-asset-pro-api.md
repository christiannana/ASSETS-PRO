# PROJET ASSET PRO — Spécifications complètes de l'API Backend

## 0. Rôle et mode de travail

Tu es un architecte et développeur backend senior NestJS / PostgreSQL. Tu dois concevoir et livrer l'API complète de la plateforme **ASSET PRO**, en code de production : propre, typé, testé, documenté.

Règles de travail :
- Respecte strictement ce document. Ne supprime et ne renomme aucune table ni aucun module sans le signaler.
- Si une information manque, fais l'hypothèse la plus raisonnable, **consigne-la dans `docs/ASSUMPTIONS.md`** et continue. Ne t'arrête pas pour poser des questions.
- Travaille par phases (section 11). À la fin de chaque phase : liste des fichiers créés, commandes pour lancer et tester, état d'avancement.
- Aucun code factice (« TODO », données en dur, endpoints vides). Tout ce qui est décrit doit fonctionner.
- Tous les messages d'erreur retournés à l'utilisateur sont en **français**. Pour le reste, applique strictement les conventions de langue de la section 3.2 (visible hors du code = français, interne au code = anglais).

---

## 1. Contexte fonctionnel

ASSET PRO est un logiciel de **gestion et d'inventaire des biens d'une entreprise unique** (pas de multi-tenant). Les biens couvrent :
- l'**immobilier** (terrains, bâtiments, locaux),
- les **immobilisations mobiles** (matériel informatique, mobilier, véhicules, équipements).

Fonctions principales :
1. Référentiel des biens (famille → catégorie → bien), avec documents joints et codes-barres.
2. Organisation géographique : Site → Localisation → Zone → Emplacement.
3. Organisation interne : Services et Centres de coûts.
4. **Transferts / affectations** de biens avec circuit de validation et historique.
5. **Campagnes d'inventaire** (planification, scan, écarts, clôture).
6. **Amortissement** des biens (calcul, plan, valeur nette comptable).
7. **Import / Export Excel** (import en masse des biens, export des biens, inventaires et écarts).
8. **Journal d'audit** de toutes les modifications des biens.
9. Gestion des utilisateurs, rôles et permissions.

Clients de l'API : application web Angular 22 et application mobile Flutter. **Le mobile est toujours connecté** (pas de mode hors ligne, pas d'endpoints de synchronisation différentielle). L'API doit toutefois être légère et rapide pour le scan de codes-barres.

---

## 2. Stack technique

| Élément | Choix |
|---|---|
| Runtime | Node.js LTS (≥ 20), TypeScript strict |
| Framework | NestJS (dernière version stable) |
| Base de données | **PostgreSQL ≥ 18 obligatoire** (fonction native `uuidv7()`, aucune extension) |
| ORM | TypeORM (migrations obligatoires, `synchronize: false`) |
| Authentification | JWT (access + refresh), Passport |
| Validation | class-validator + class-transformer, `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`, `transform`) |
| Documentation de l'API | **Aucun Swagger / OpenAPI** (ne pas installer `@nestjs/swagger`). Les exemples d'appels sont dans le `README.md`. |
| Config | `@nestjs/config` avec validation du schéma d'environnement (Joi ou Zod) |
| Excel | `exceljs` |
| Codes-barres | `bwip-js` (génération d'images) |
| Sécurité | `helmet`, CORS configurable, `@nestjs/throttler` |
| Mots de passe | `argon2` (ou `bcrypt` coût ≥ 12) |
| Santé | `@nestjs/terminus` (`/api/health`) |
| Logs | Logger structuré (pino ou Logger Nest), identifiant de requête |
| Tests | Jest (unitaires) + Supertest (e2e) |
| Conteneurs | Dockerfile multi-stage + `docker-compose.yml` (api + postgres, image `postgres:18` ou plus récente ; sur ces images le volume de données se monte sur `/var/lib/postgresql`, et non sur `/var/lib/postgresql/data`) |

---

## 3. Architecture et conventions

### 3.1 Structure du projet
Architecture modulaire NestJS, un module par domaine :

```
src/
  main.ts
  app.module.ts
  config/                 # config + validation env
  common/                 # decorators, guards, filters, interceptors, pipes, dto de base, utils
  database/
    migrations/
    seeds/
    base.entity.ts
  modules/
    auth/
    users/
    roles/                  # roles + permissions
    sites/
    locations/              # localisations
    zones/
    places/                 # emplacements
    departments/            # services
    cost-centers/           # centres_couts
    suppliers/              # fournisseurs
    asset-families/         # famille_biens
    asset-categories/       # categorie_biens
    assets/                 # biens_immos
    barcodes/               # codes_barres
    documents/
    transfers/              # transferts_biens
    inventory-campaigns/    # campagnes_inventaire
    depreciation/           # amortissements_biens
    import-export/
    audit/
    settings/               # parametres
    health/
docs/
  ASSUMPTIONS.md
  DATA_MODEL.md           # schéma + diagramme (Mermaid ER)
test/
```

Chaque module contient : `*.module.ts`, `*.controller.ts`, `*.service.ts`, `entities/`, `dto/` (create, update, query, response), et ses tests.

### 3.2 Conventions de nommage
**Règle de langue (stricte, sans exception)** : tout ce qui est **visible hors du code** (tables, colonnes, routes, champs JSON, valeurs d'enum) est en **français**. Tout ce qui est **interne au code** (noms de classes, services, méthodes, variables, fichiers, dossiers) est en **anglais**.

- Tables : `snake_case`, pluriel, français (ex. `biens_immos`, `centres_couts`). Les classes d'entité sont en anglais, au singulier, liées à la table par `@Entity('biens_immos')` (ex. `Asset`, `Place`, `Department`).
- Colonnes : `snake_case` français (ex. `date_acquisition`). Les propriétés des entités **et des DTO** sont en `camelCase` français identique à la colonne (ex. `dateAcquisition`), reliées par `@Column({ name: 'date_acquisition' })`. Les champs JSON gardent ainsi le vocabulaire métier.
- Routes : préfixe global `/api/v1`, ressources au pluriel en kebab-case français (ex. `/api/v1/biens`, `/api/v1/campagnes-inventaire`), comme décrit en section 6.
- Enums stockés en `varchar` avec contrainte `CHECK`, valeurs en `UPPER_SNAKE_CASE` français (ex. `EN_SERVICE`).
- Correspondance des dossiers et classes (section 3.1) : bien → `asset`, emplacement → `place`, localisation → `location`, famille → `asset-family`, catégorie → `asset-category`, service → `department`, centre de coûts → `cost-center`, fournisseur → `supplier`, transfert → `transfer`, campagne d'inventaire → `inventory-campaign`, amortissement → `depreciation`, paramètre → `setting`, code-barres → `barcode`.

### 3.3 Colonnes communes (BaseEntity)
Toutes les tables métier héritent de :
- `id` : `uuid` (PK, `DEFAULT uuidv7()`, voir « Identifiants » ci-dessous),
- `created_at`, `updated_at` : `timestamptz`,
- `created_by`, `updated_by` : `uuid` nullable (FK logique vers `users`),
- `deleted_at` : `timestamptz` nullable (**suppression logique**, sauf tables de jointure pures, journal d'audit et lignes d'inventaire),
- `version` : entier (verrou optimiste `@VersionColumn`) sur les tables modifiées de façon concurrente : `biens_immos`, `campagnes_inventaire`, `transferts_biens`.

Les montants sont en `numeric(18,2)`. Les dates sans heure en `date`, les horodatages en `timestamptz` (UTC en base).

**Identifiants (UUID v7)** : toutes les clés primaires `uuid` utilisent `DEFAULT uuidv7()` (PostgreSQL 18), jamais `gen_random_uuid()` ni `uuid_generate_v4()`. Côté TypeORM : `@PrimaryColumn('uuid', { default: () => 'uuidv7()' })`, et non `@PrimaryGeneratedColumn('uuid')` (qui génère un UUID v4). Quand l'application doit connaître un identifiant avant l'insertion (ex. le `jti` d'un refresh token), elle génère un UUID v7 avec le paquet `uuid` (`v7()`), jamais `crypto.randomUUID()` (v4). Les identifiants existants ne sont pas réécrits : seul le défaut change. Un test vérifie que les nouveaux identifiants sont de version 7 (le 13ᵉ caractère de l'UUID vaut `7`).

**Suppression logique et unicité** : toute contrainte d'unicité sur une table qui porte `deleted_at` doit être un **index unique partiel** `WHERE deleted_at IS NULL` (jamais une contrainte `UNIQUE` simple). Cela permet de recréer un code ou un email après suppression logique. Les unicités composites (ex. `site_id` + `code`) suivent la même règle. Exception : `codes_barres.valeur` reste unique globalement, même désactivé (7.2).

---

## 4. Modèle de données

> Les 15 tables principales fournies sont **conservées** (noms normalisés en snake_case ; `JOURNAL_AUDI_BIENS` est corrigé en `journal_audit_biens`). Des tables complémentaires et **toutes les tables de jointure** pour les relations plusieurs-à-plusieurs sont ajoutées ci-dessous.

### 4.1 Sécurité et accès

**`users`**
| Colonne | Type | Contraintes |
|---|---|---|
| matricule | varchar(30) | unique |
| nom, prenom | varchar(100) | not null |
| email | varchar(150) | unique, not null |
| telephone | varchar(30) | nullable |
| mot_de_passe_hash | varchar | not null, jamais exposé |
| service_id | uuid | FK → services, nullable |
| actif | boolean | défaut true |
| doit_changer_mdp | boolean | défaut true |
| derniere_connexion | timestamptz | nullable |
| tentatives_echec | int | défaut 0 (verrouillage après 5 échecs) |
| verrouille_jusqu_a | timestamptz | nullable |

**`roles`** : `code` (unique, ex. `ADMIN`), `libelle`, `description`, `systeme` (boolean, rôles non supprimables).

**`permissions`** (complémentaire) : `code` (unique, format `ressource:action`, ex. `biens:create`), `libelle`, `module`.

**`refresh_tokens`** (complémentaire) : `user_id` FK, `token_hash`, `expires_at`, `revoked_at`, `remplace_par_id`, `ip`, `user_agent`.

**`jetons_reinitialisation`** (complémentaire) : `user_id` FK, `token_hash`, `expires_at` (1 h), `utilise_le` (nullable, jeton à usage unique), `ip`.

### 4.2 Organisation géographique (hiérarchie à 4 niveaux)

**`sites`** : `code` (unique), `nom`, `adresse`, `ville`, `pays`, `latitude`, `longitude`, `actif`.
**`localisations`** (bâtiment, étage, aile) : `code`, `nom`, `type` (BATIMENT, ETAGE, AUTRE), `site_id` FK not null. Unique (`site_id`, `code`).
**`zones`** : `code`, `nom`, `localisation_id` FK not null. Unique (`localisation_id`, `code`).
**`emplacements`** (bureau, salle, entrepôt…) : `code`, `nom`, `type`, `zone_id` FK not null, `capacite` nullable. Unique (`zone_id`, `code`).

Hiérarchie : `sites 1—N localisations 1—N zones 1—N emplacements`.

### 4.3 Organisation interne

**`services`** : `code` (unique), `nom`, `parent_id` (auto-référence, hiérarchie), `responsable_id` FK → users **nullable**, `site_id` FK nullable, `actif`. Attention : `users.service_id` et `services.responsable_id` forment une **dépendance circulaire**. Dans la migration, crée d'abord les deux tables sans ces deux clés étrangères, puis ajoute-les par `ALTER TABLE ... ADD CONSTRAINT` (voir 4.10).
**`centres_couts`** : `code` (unique), `libelle`, `actif`.

### 4.4 Référentiel des biens

**`fournisseurs`** : `code` (unique), `raison_sociale`, `contact_nom`, `telephone`, `email`, `adresse`, `actif`. Évite les doublons de saisie (un fournisseur = une ligne, référencée par les biens).

**`famille_biens`** : `code` (unique), `libelle`, `description`, `nature` (IMMOBILIER, MOBILIER_EQUIPEMENT, MATERIEL_INFORMATIQUE, VEHICULE, AUTRE). La nature d'un bien se déduit de sa catégorie, puis de sa famille ; elle n'est **pas** dupliquée sur le bien.
**`categorie_biens`** : `code` (unique), `libelle`, `famille_id` FK not null, `prefixe_code` (préfixe de génération des codes biens), `amortissable` (boolean), `mode_amortissement_defaut` (LINEAIRE, DEGRESSIF, NON_AMORTISSABLE), `duree_amortissement_defaut_mois` (int), `taux_defaut` (numeric(7,4)).

**`biens_immos`** (table centrale)
| Colonne | Type | Contraintes |
|---|---|---|
| code_bien | varchar(40) | unique, généré (voir 7.1) |
| designation | varchar(255) | not null |
| description | text | nullable |
| categorie_id | uuid | FK not null |
| emplacement_id | uuid | FK nullable en base (emplacement actuel) ; **obligatoire à la création via l'API** (le site du bien, son code et la visibilité par site en dépendent) |
| service_id | uuid | FK nullable (service affectataire) |
| centre_cout_id | uuid | FK nullable |
| responsable_id | uuid | FK → users, nullable (détenteur) |
| bien_parent_id | uuid | auto-référence (composants / accessoires) |
| etat | varchar | NEUF, BON, USAGE, DEFECTUEUX, HORS_SERVICE |
| statut | varchar | EN_STOCK, EN_SERVICE, EN_MAINTENANCE, CEDE, MIS_AU_REBUT, PERDU, VOLE |
| marque, modele, numero_serie | varchar | nullable |
| fournisseur_id | uuid | FK → fournisseurs, nullable |
| numero_facture, numero_bon_commande | varchar | nullable |
| date_acquisition | date | not null |
| date_mise_en_service | date | nullable |
| valeur_acquisition | numeric(18,2) | not null, ≥ 0 |
| devise | char(3) | défaut = paramètre `devise_defaut` (4.9) |
| valeur_residuelle | numeric(18,2) | défaut 0 |
| mode_amortissement | varchar | LINEAIRE, DEGRESSIF, NON_AMORTISSABLE (hérite de la catégorie par défaut) |
| duree_amortissement_mois | int | nullable |
| taux_amortissement | numeric(7,4) | nullable |
| coefficient_degressif | numeric(5,2) | nullable |
| garantie_fin | date | nullable |
| date_sortie, motif_sortie, valeur_cession | | nullable |
| attributs_specifiques | jsonb | ex. immobilier : superficie_m2, titre_foncier, adresse ; véhicule : immatriculation, kilométrage |

**`codes_barres`** : `bien_id` FK not null, `valeur` (varchar, **unique** globalement), `type` (CODE128, QR, EAN13), `actif` (boolean), `genere_le`, `desactive_le`, `motif_desactivation`. Un bien peut avoir plusieurs codes dans le temps mais **un seul actif** (index unique partiel sur `bien_id` où `actif = true`).

**`documents`** : `nom_original`, `nom_stockage`, `chemin`, `mime_type`, `taille_octets`, `hash_sha256`, `type_document` (FACTURE, BON_LIVRAISON, GARANTIE, PV_RECEPTION, PHOTO, CONTRAT, AUTRE), `description`, `uploaded_by` FK. Aucune clé étrangère métier directe : le rattachement se fait par tables de jointure (4.7).

### 4.5 Transferts de biens

**`transferts_biens`** (en-tête) : `reference` (unique, généré), `type` (TRANSFERT, AFFECTATION, RETOUR), `statut` (BROUILLON, SOUMIS, VALIDE, REJETE, ANNULE, EXECUTE), `service_source_id`, `service_destination_id`, `emplacement_destination_id`, `responsable_destination_id` (FK users), `motif`, `demandeur_id`, `valideur_id`, `date_demande`, `date_validation`, `date_execution`, `commentaire_validation`.

**`transferts_biens_lignes`** (jointure N—N transfert ↔ bien, avec données) : `transfert_id` FK, `bien_id` FK, `emplacement_source_id`, `service_source_id`, `responsable_source_id`, `etat_au_depart`, `observation`. Unique (`transfert_id`, `bien_id`).

### 4.6 Campagnes d'inventaire

**`campagnes_inventaire`** : `code` (unique), `libelle`, `description`, `date_debut`, `date_fin`, `statut` (PLANIFIEE, EN_COURS, CLOTUREE, ANNULEE), `responsable_id` FK → users, `date_cloture`, `cloture_par` FK.

**`campagnes_perimetres`** (jointure N—N campagne ↔ périmètre) : `campagne_id` FK, `site_id` FK not null, `localisation_id` FK nullable, `zone_id` FK nullable. Définit le périmètre : un site entier, ou une localisation, ou une zone précise.

**`campagnes_agents`** (jointure N—N campagne ↔ agents) : `campagne_id` FK, `user_id` FK, `zone_id` FK nullable (zone assignée), `role_campagne` (AGENT, SUPERVISEUR). Unique (`campagne_id`, `user_id`, `zone_id`).

**`campagnes_inventaire_lignes`** (résultat par bien) :
| Colonne | Type |
|---|---|
| campagne_id | FK not null |
| bien_id | FK **nullable** (null = bien inconnu en surplus) |
| code_scanne | varchar (valeur lue) |
| emplacement_theorique_id | FK nullable |
| emplacement_constate_id | FK nullable |
| etat_constate | varchar nullable |
| statut_ligne | A_VERIFIER, TROUVE, NON_TROUVE, DEPLACE, SURPLUS, ETAT_DIFFERENT |
| scanne_par | FK users |
| scanne_le | timestamptz |
| ecart_valide | boolean (défaut false) |
| commentaire, photo_document_id | nullable |

Unique (`campagne_id`, `bien_id`) lorsque `bien_id` n'est pas null. À l'ouverture d'une campagne (`EN_COURS`), les lignes `A_VERIFIER` sont générées pour tous les biens du périmètre.

### 4.7 Tables de jointure documents (N—N)

- **`biens_documents`** : `bien_id`, `document_id`, `date_lien`. Unique (`bien_id`, `document_id`).
- **`transferts_documents`** : `transfert_id`, `document_id`.
- **`campagnes_documents`** : `campagne_id`, `document_id`.

### 4.8 Autres tables de jointure (N—N)

- **`users_roles`** : `user_id`, `role_id` (un utilisateur peut avoir plusieurs rôles). PK composite.
- **`roles_permissions`** : `role_id`, `permission_id`. PK composite.
- **`users_sites`** : `user_id`, `site_id` (sites auxquels l'utilisateur a accès ; si aucun, accès à tous les sites pour les administrateurs uniquement). PK composite.
- **`services_centres_couts`** : `service_id`, `centre_cout_id`, `principal` (boolean). Un service peut être rattaché à plusieurs centres de coûts et inversement.

### 4.9 Amortissement, audit, import

**`amortissements_biens`** : `bien_id` FK, `exercice` (int, année), `date_debut_periode`, `date_fin_periode`, `base_amortissable`, `dotation` (numeric(18,2)), `cumul_amortissements`, `valeur_nette_comptable`, `mode` (LINEAIRE, DEGRESSIF), `calcule_le`, `calcule_par`, `verrouille` (boolean). Unique (`bien_id`, `exercice`).

**`journal_audit_biens`** (**append-only**, aucun UPDATE ni DELETE autorisé, y compris applicativement) : `bien_id` FK, `user_id` FK, `action` (CREATION, MODIFICATION, SUPPRESSION, RESTAURATION, TRANSFERT, CHANGEMENT_STATUT, SORTIE, AJOUT_DOCUMENT, RETRAIT_DOCUMENT, GENERATION_CODE_BARRE, INVENTAIRE, AMORTISSEMENT, IMPORT), `anciennes_valeurs` jsonb, `nouvelles_valeurs` jsonb, `champs_modifies` text[], `reference_externe` (ex. id transfert ou campagne), `ip`, `user_agent`, `created_at`. Indexé sur (`bien_id`, `created_at` desc).

**`import_jobs`** : `type` (BIENS, ...), `nom_fichier`, `statut` (EN_COURS, TERMINE, ECHEC, PARTIEL), `total_lignes`, `lignes_ok`, `lignes_erreur`, `rapport_erreurs` jsonb, `mode` (SIMULATION, EXECUTION), `lance_par`, `termine_le`.

**`parametres`** (configuration applicative modifiable sans redéploiement) : `cle` (unique), `valeur` (jsonb), `type` (STRING, NUMBER, BOOLEAN, JSON), `description`, `modifiable` (boolean). Valeurs initiales (seed) : `devise_defaut` = `XAF`, `amortissement_prorata` = `MOIS` (ou `JOUR`), `coefficients_degressifs` = `{"3-4":1.25,"5-6":1.75,"7+":2.25}`, `taille_max_upload_mo` = 20, `duree_verrouillage_connexion_min` = 15. Lecture mise en cache, invalidée à la modification. Seuls les rôles disposant de `parametres:update` peuvent les changer ; chaque changement est journalisé.

**`sequences_codes`** : `cle` (ex. `BIEN-2026-IT`), `derniere_valeur`. Incrément atomique (verrou de ligne ou séquence Postgres).

### 4.10 Index et contraintes obligatoires
- Index sur toutes les clés étrangères.
- Index **uniques partiels** (`WHERE deleted_at IS NULL`) pour toutes les unicités des tables à suppression logique (voir 3.3).
- Clés étrangères circulaires (`users.service_id` ↔ `services.responsable_id`) : ajoutées après la création des tables, avec `DEFERRABLE INITIALLY DEFERRED`, et colonnes nullables pour permettre l'insertion du premier utilisateur et du premier service (seed).
- Index sur `biens_immos` : `code_bien`, `categorie_id`, `emplacement_id`, `service_id`, `statut`, `numero_serie`, recherche texte (`pg_trgm` sur `designation`).
- Contraintes `CHECK` sur les montants (≥ 0) et sur les enums.
- Règles `ON DELETE` explicites (RESTRICT par défaut ; CASCADE uniquement sur les tables de jointure pures).
- Fournis `docs/DATA_MODEL.md` avec un **diagramme ER Mermaid** complet.

---

## 5. Sécurité et authentification

- Connexion par `email` + mot de passe → `access_token` (15 min) + `refresh_token` (7 jours, **rotation à chaque usage**, stocké haché, révocable).
- Endpoints : `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`, `POST /auth/forgot-password` et `POST /auth/reset-password` (jeton à usage unique, expiration 1 h ; l'envoi d'email est abstrait derrière une interface `MailService`).
- Politique de mot de passe : 10 caractères minimum, majuscule, minuscule, chiffre, symbole. Verrouillage temporaire après 5 échecs consécutifs.
- **RBAC par permissions** : décorateur `@RequirePermissions('biens:create')` + `PermissionsGuard`. Les permissions d'un utilisateur = union des permissions de ses rôles. Guard JWT global, avec décorateur `@Public()` pour les routes ouvertes.
- **Filtrage par site** : un utilisateur non administrateur ne voit que les biens, emplacements et campagnes des sites présents dans `users_sites`.
- Rôles initiaux (seed) : `ADMIN` (tout), `GESTIONNAIRE_PATRIMOINE`, `RESPONSABLE_SERVICE`, `AGENT_INVENTAIRE`, `AUDITEUR` (lecture seule). Fournis la matrice rôles × permissions dans `docs/`.
- `helmet`, CORS par liste blanche d'origines, rate limiting global et plus strict sur `/auth/*`, aucune donnée sensible dans les logs ni les réponses.

---

## 6. Modules et endpoints

Pour chaque ressource CRUD : `GET /` (liste paginée), `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id` (suppression logique), `POST /:id/restore` quand pertinent.

### 6.1 Référentiels
`users`, `roles` (+ `GET /permissions`, `PUT /roles/:id/permissions`), `sites`, `localisations`, `zones`, `emplacements`, `services`, `centres-couts`, `fournisseurs`, `familles-biens`, `categories-biens`.
- `parametres` : `GET /parametres` (liste), `GET /parametres/:cle`, `PUT /parametres/:cle` uniquement (pas de création ni de suppression par l'API).
- Endpoints de relations : `PUT /users/:id/roles`, `PUT /users/:id/sites`, `PUT /services/:id/centres-couts`.
- Endpoint d'arborescence : `GET /sites/:id/arborescence` (localisations → zones → emplacements).
- Un référentiel ne peut pas être supprimé s'il est utilisé (erreur 409 explicite avec le nombre d'éléments liés).

### 6.2 Biens (`/biens`)
- CRUD complet, avec recherche plein texte et filtres : catégorie, famille, nature (celle de la famille), fournisseur, site, localisation, zone, emplacement, service, centre de coûts, statut, état, plage de dates d'acquisition, plage de valeurs, `avecCodeBarre`.
- `GET /biens/:id/historique` (journal d'audit paginé), `GET /biens/:id/documents`, `POST /biens/:id/documents` (upload), `DELETE /biens/:id/documents/:documentId`.
- `POST /biens/:id/sortie` (cession, rebut, perte, vol) : change le statut, renseigne la sortie, arrête l'amortissement.
- `GET /biens/scan/:valeurCodeBarre` : **recherche ultra-rapide par code-barres** pour le mobile (réponse allégée : identité, emplacement, état, statut).
- `GET /biens/statistiques` : totaux par statut, famille, site, valeur d'acquisition et VNC cumulées.

### 6.3 Codes-barres (`/codes-barres`)
- `POST /biens/:id/code-barre` : génère un code unique (format en 7.2) ; désactive l'ancien si `remplacer=true`.
- `POST /codes-barres/generer-lot` : génération pour une liste ou un filtre de biens sans code.
- `GET /codes-barres/:id/image?format=png|svg` : image du code (bwip-js).
- La planche d'étiquettes PDF est **hors périmètre**.

### 6.4 Documents (`/documents`)
- Upload `multipart/form-data` (limite 20 Mo, types autorisés : pdf, jpg, png, docx, xlsx), contrôle du type MIME réel (pas seulement l'extension), calcul SHA-256, détection de doublons.
- Stockage derrière une interface `StorageService` (implémentation **disque local** par défaut, chemin configurable ; prête pour un stockage S3-compatible).
- `GET /documents/:id/download` avec contrôle de permission, jamais d'URL publique directe.

### 6.5 Transferts (`/transferts`)
- `POST /transferts` (brouillon, avec lignes), `PATCH /transferts/:id`, `POST /transferts/:id/soumettre`, `/valider`, `/rejeter` (motif obligatoire), `/annuler`, `/executer`.
- `GET /transferts/:id` (avec lignes et documents), liste filtrable (statut, service, site, période, bien).
- Documents joints via `/transferts/:id/documents`.
- Un export PDF/Excel du bon de transfert est fourni en Excel (PDF hors périmètre).

### 6.6 Campagnes d'inventaire (`/campagnes-inventaire`)
- CRUD de la campagne + `PUT /:id/perimetres`, `PUT /:id/agents`.
- `POST /:id/demarrer` : passe en EN_COURS et génère les lignes `A_VERIFIER` à partir du périmètre.
- `POST /:id/scans` : enregistre un scan (`codeBarre`, `emplacementConstateId`, `etatConstate`, `commentaire`, `photo` optionnelle). Retourne immédiatement le bien reconnu et le statut calculé (TROUVE, DEPLACE, ETAT_DIFFERENT, SURPLUS). Idempotent : re-scanner un même bien met à jour la ligne.
- `POST /:id/scans/lot` : plusieurs scans en une requête (jusqu'à 200).
- `GET /:id/lignes` (filtres par statut, zone, agent), `GET /:id/avancement` (taux de couverture global, par zone, par agent).
- `GET /:id/ecarts` : biens non trouvés, déplacés, en surplus, états différents.
- `POST /:id/ecarts/:ligneId/valider` : valide un écart ; `POST /:id/ecarts/appliquer` : met à jour les emplacements/états des biens concernés (avec écriture dans le journal d'audit), réservé aux rôles autorisés.
- `POST /:id/cloturer` : refuse la clôture s'il reste des lignes `A_VERIFIER` non traitées, sauf paramètre `forcer=true` (permission dédiée, les lignes restantes passent NON_TROUVE).
- `GET /:id/rapport` : export Excel du résultat (voir 6.8).

### 6.7 Amortissements (`/amortissements`)
- `POST /amortissements/calculer` : `{ exercice, siteId?, categorieId?, bienIds?, simulation }`. En simulation, retourne les résultats sans enregistrer.
- `GET /biens/:id/plan-amortissement` : plan complet jusqu'à fin de vie.
- `GET /amortissements?exercice=...` : dotations par exercice, avec totaux par catégorie et par centre de coûts.
- `POST /amortissements/exercices/:exercice/verrouiller` : empêche tout recalcul de l'exercice.
- Règles de calcul en 7.4.

### 6.8 Import / Export Excel (`/import-export`)
**Import des biens**
- `GET /import-export/biens/modele` : télécharge le modèle `.xlsx` (en-têtes, feuille de listes de valeurs : catégories, sites, emplacements, fournisseurs, états, statuts ; instructions).
- `POST /import-export/biens/importer` (fichier + `mode=SIMULATION|EXECUTION`) : validation ligne par ligne (champs obligatoires, types, références existantes par **code**, doublons de `numero_serie` / `code_bien`). Import transactionnel par lots ; mode `PARTIEL` possible (les lignes valides sont importées, les erreurs rapportées).
- `GET /import-export/jobs/:id` : statut et rapport d'erreurs (numéro de ligne, colonne, message en français).
- Limite : 10 000 lignes par fichier ; traitement par flux pour éviter la surcharge mémoire.

**Exports**
- `GET /import-export/biens/exporter` : mêmes filtres que la liste des biens.
- `GET /campagnes-inventaire/:id/rapport` : feuilles Synthèse, Lignes, Écarts.
- `GET /import-export/amortissements/exporter?exercice=`
- `GET /import-export/transferts/:id/exporter`
- Les exports respectent le filtrage par site et les permissions de l'utilisateur.

### 6.9 Audit (`/audit`)
- `GET /audit/biens` : consultation filtrée (bien, utilisateur, action, période). Lecture seule, permission `audit:read`.
- L'écriture dans le journal est **automatique** (interceptor ou subscriber TypeORM) pour toute création, modification, suppression, transfert, changement de statut, sortie, ajout de document, inventaire et amortissement concernant un bien, avec différentiel des valeurs. Les mots de passe et données sensibles ne sont jamais journalisés.

---

## 7. Règles métier

### 7.1 Codes générés
- `code_bien` : `{PREFIXE_CATEGORIE}-{CODE_SITE}-{ANNEE}-{SEQUENCE sur 5 chiffres}`, ex. `INF-DLA01-2026-00042`. `ANNEE` = année de `date_acquisition` ; `CODE_SITE` = code du site de l'emplacement du bien. Une séquence par couple (préfixe, site, année), clé `BIEN-{ANNEE}-{PREFIXE}-{CODE_SITE}` dans `sequences_codes`, incrémentée de façon atomique **dans la même transaction que l'insertion du bien** (upsert `INSERT … ON CONFLICT DO UPDATE … RETURNING`) : sans doublon ni trou en cas de concurrence ou d'annulation. Le `code_bien` ne change jamais après la création.
- `reference` de transfert : `TRF-{ANNEE}-{SEQUENCE 5 chiffres}`. Campagne : `INV-{ANNEE}-{SEQUENCE 3 chiffres}`.

### 7.2 Valeur du code-barres
- Par défaut `CODE128` portant le `code_bien`. Option `QR` (qui encode la même valeur texte). La valeur est unique et jamais réutilisée, même après désactivation.
- La première valeur d'un bien est son `code_bien`. Chaque réémission (remplacement) ajoute un suffixe de rang : `{code_bien}-R2`, `-R3`… (les valeurs désactivées ne sont jamais réattribuées).
- `EAN13` n'est pas généré par l'API : il n'est accepté que pour enregistrer une étiquette existante, avec une valeur de 13 chiffres à clé de contrôle valide.

### 7.3 Statuts et transitions
- Bien : `EN_STOCK → EN_SERVICE ↔ EN_MAINTENANCE`, et `→ CEDE | MIS_AU_REBUT | PERDU | VOLE` (états terminaux : plus de transfert ni de modification, hormis la restauration par permission spéciale).
- Transfert : `BROUILLON → SOUMIS → VALIDE | REJETE`, `VALIDE → EXECUTE`, annulation possible avant exécution. Transition invalide → 409 avec message explicite.
- Campagne : `PLANIFIEE → EN_COURS → CLOTUREE`, `ANNULEE` possible avant clôture.
- Le demandeur d'un transfert ne peut pas le valider lui-même.
- **L'exécution d'un transfert** met à jour atomiquement (transaction) `emplacement_id`, `service_id`, `responsable_id` des biens et écrit une entrée d'audit par bien.
- Un bien présent dans un transfert actif (SOUMIS ou VALIDE) ne peut pas figurer dans un autre transfert actif.
- Un bien ne peut avoir qu'une seule ligne par campagne ; une campagne EN_COURS verrouille les modifications d'emplacement des biens de son périmètre hors transfert exécuté (avertissement journalisé, pas de blocage dur).

### 7.4 Amortissement
- Un bien est amortissable si sa catégorie l'est et si `mode_amortissement ≠ NON_AMORTISSABLE`. Les terrains sont non amortissables.
- Base amortissable = `valeur_acquisition − valeur_residuelle`.
- **Linéaire** : dotation annuelle = base / durée en années, avec **prorata temporis au mois** (ou au jour, selon le paramètre `amortissement_prorata`) pour la première et la dernière année, à partir de `date_mise_en_service` (à défaut `date_acquisition`).
- **Dégressif** : taux = taux linéaire × coefficient (lu dans le paramètre `coefficients_degressifs`, défaut 1,25 / 1,75 / 2,25 selon la durée), avec bascule automatique en linéaire lorsque la dotation linéaire du reliquat devient supérieure.
- Aucune dotation après `date_sortie` (la dernière dotation est calculée au prorata). La VNC ne descend jamais sous la valeur résiduelle.
- Un exercice verrouillé n'est jamais recalculé. Tout calcul est journalisé (action `AMORTISSEMENT`).
- Les calculs utilisent une bibliothèque décimale (ex. `decimal.js`), **jamais de flottants** ; écrire des tests unitaires avec des cas chiffrés.

### 7.5 Intégrité
- Suppression d'un site, localisation, zone ou emplacement refusée s'il contient des éléments enfants ou des biens.
- Suppression d'une catégorie ou d'une famille refusée si elle est utilisée.
- Le service doit appartenir à une hiérarchie sans cycle (validation lors de la modification de `parent_id`).
- Unicité insensible à la casse sur les codes.

---

## 8. Exigences transverses

- **Pagination** standard : `?page=1&limit=20&sort=champ:asc&search=...`. Réponse : `{ data: [...], meta: { total, page, limit, totalPages } }`. Limite maximale 100.
- **Format d'erreur uniforme** : `{ statusCode, error, message, details?, path, timestamp, requestId }`. Filtre d'exceptions global qui traduit les erreurs TypeORM (unicité → 409, clé étrangère → 409/422).
- **Format de réponse** : DTO de réponse explicites (jamais d'entité brute) ; `ClassSerializerInterceptor`.
- **Pas de Swagger / OpenAPI** : n'installe pas `@nestjs/swagger`, n'ajoute aucun décorateur `@Api*` et n'expose aucune page de documentation automatique. La documentation des endpoints se limite au `README.md` (liste des routes avec un exemple d'appel par module).
- **Transactions** pour toute opération multi-tables (transferts, clôture de campagne, import, calcul d'amortissement).
- **Performance** : pas de requêtes N+1 (relations chargées explicitement), requêtes SQL optimisées pour les listes et l'avancement des campagnes (agrégations en base).
- **Configuration** par variables d'environnement : fournis `.env.example` complet (base de données, JWT, durées, stockage, CORS, SMTP ; la devise et les réglages métier sont dans la table `parametres`).
- **Migrations** : une migration initiale propre créant tout le schéma, plus un **seed** idempotent (permissions, rôles, matrice, compte administrateur initial dont le mot de passe vient de l'environnement, paramètres par défaut, quelques référentiels d'exemple).
- Fuseau : stockage UTC, affichage géré par les clients.

---

## 9. Tests et qualité

- ESLint + Prettier configurés, TypeScript `strict`.
- Tests unitaires des services critiques : génération de codes, transitions de statut, calcul d'amortissement (linéaire, dégressif, prorata, bascule, sortie), détermination du statut d'une ligne d'inventaire, validation d'import.
- Tests e2e (Supertest, base PostgreSQL de test) : authentification complète (login, refresh avec rotation, logout), RBAC (accès refusé/accordé), cycle de vie d'un transfert, déroulé complet d'une campagne (démarrer → scanner → écarts → clôturer), import Excel (simulation puis exécution).
- Couverture visée ≥ 70 % sur les services métier.

---

## 10. Hors périmètre (ne pas développer)

Documentation Swagger / OpenAPI, génération de planches d'étiquettes PDF, mode hors ligne / synchronisation mobile, multi-entreprises (multi-tenant), intégration comptable externe, notifications push, interface front (Angular et Flutter font l'objet de projets séparés).

---

## 11. Plan de livraison par phases

1. **Fondations** : projet, config, Docker, base entity, filtres/pipes/interceptors, health, migrations initiales (toutes les tables, y compris jointures), `DATA_MODEL.md`.
2. **Sécurité** : auth JWT + refresh, users, rôles, permissions, guards, seed.
3. **Référentiels** : sites → emplacements, services, centres de coûts, fournisseurs, familles, catégories, paramètres.
4. **Biens** : CRUD, recherche, codes générés, codes-barres, documents, audit automatique, `scan/:code`.
5. **Transferts** : circuit complet avec audit.
6. **Campagnes d'inventaire** : périmètres, agents, scans, écarts, clôture.
7. **Amortissements**.
8. **Import / Export Excel**.
9. **Durcissement** : tests e2e, performance, sécurité, README complet (installation, variables d'environnement, commandes de migration et de seed, exemples d'appels).

## 12. Livrables et critères d'acceptation

**Livrables** : code source complet, migrations, seeds, `docker-compose.yml`, `.env.example`, `README.md`, `docs/DATA_MODEL.md`, `docs/ASSUMPTIONS.md`, tests.

**Critères d'acceptation** :
- `docker compose up` démarre l'API et la base ; les migrations et le seed s'exécutent sans erreur.
- Tous les endpoints de la section 6 existent, sont protégés (authentification et permissions) et illustrés par un exemple d'appel dans le `README.md`.
- Aucune table de la section 4 ne manque ; toutes les relations N—N passent par une table de jointure.
- Les règles de la section 7 sont couvertes par des tests qui passent.
- Tous les identifiants générés sont des UUID v7 ; aucune colonne `id` ne retombe sur `gen_random_uuid()`.
- Aucun secret en dur, aucun mot de passe en clair, aucune entité brute exposée.
