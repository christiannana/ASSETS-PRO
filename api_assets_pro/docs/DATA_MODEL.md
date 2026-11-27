# Modèle de données — ASSET PRO API

Schéma PostgreSQL (≥ 18) créé par les migrations de `src/database/migrations/` :
`1795566807464-InitialSchema.ts` (phase 1), `1795572000000-AlignSecurityColumns.ts`
(phase 2, renommage de `users.tentatives_echec`, `jetons_reinitialisation.token_hash` et
`expires_at`), `1795600000000-UseUuidV7Defaults.ts` (défaut `uuidv7()` de chaque `id`) et
`1795601000000-UniqueCategoryCodePrefix.ts` (unicité et longueur du préfixe de catégorie).
Il comporte **35 tables**, sans compter la table technique `migrations` de TypeORM.

Ce document décrit l'état du schéma à la fin de la phase 2. Le diagramme ER a été généré à
partir de la base migrée avec `scripts/er-diagram.sql`. Les contraintes et index se listent
avec `scripts/constraints-list.sql`, et `scripts/verify-schema.sql` vérifie les points clés.

## 1. Conventions

| Sujet                | Règle                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Langue               | Classes et propriétés TypeScript en anglais (`Asset`, `AssetCategory`…). Tables et colonnes en français, en `snake_case`. Les noms imposés par la spécification sont conservés (voir `ASSUMPTIONS.md`). |
| Clés primaires       | `id uuid DEFAULT uuidv7()` (PostgreSQL 18, migration `UseUuidV7Defaults`). Les tables de liaison pures ont une clé composite.                                                                           |
| Colonnes communes    | `BaseEntity` : `id`, `created_at`, `updated_at`, `created_by`, `updated_by`, `deleted_at`. `TrackedEntity` reprend les mêmes colonnes sans `deleted_at`, pour les tables sans suppression logique.      |
| Suppression logique  | `deleted_at IS NULL` signifie que la ligne est active. Toute unicité métier se fait par un **index unique partiel** `WHERE deleted_at IS NULL`.                                                         |
| Codes                | Unicité **insensible à la casse** via `lower(code)`.                                                                                                                                                    |
| Énumérations         | `varchar` contrôlé par une contrainte `CHECK (col IN (...))`, sans type `ENUM` PostgreSQL, ce qui évite des migrations lourdes pour ajouter une valeur.                                                 |
| Montants             | `numeric(18,2)`, avec un CHECK `>= 0`. Les taux sont en `numeric(7,4)`, en pourcentage de 0 à 100.                                                                                                      |
| Dates                | Horodatages en `timestamptz` ; dates métier en `date`.                                                                                                                                                  |
| Verrou optimiste     | Colonne `version` sur `biens_immos`, `transferts_biens` et `campagnes_inventaire`.                                                                                                                      |
| Clés étrangères      | `ON DELETE RESTRICT` par défaut. `CASCADE` seulement sur les tables de liaison pures. Les deux FK circulaires sont `DEFERRABLE INITIALLY DEFERRED`. **Toutes les FK sont indexées.**                    |
| Noms des contraintes | `pk_<table>`, `fk_<table>_<colonnes>`, `idx_<table>_<colonnes>`, `uq_<table>_<colonnes>`, `chk_<table>_<règle>`.                                                                                        |

## 2. Tables par domaine

### Sécurité

| Table                     | Entité               | Rôle                                                                                                                                                                                                                                                     |
| ------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                   | `User`               | Comptes. Unicité de `email` et `matricule`, insensible à la casse, sur les lignes non supprimées. `mot_de_passe_hash` n'est jamais sélectionné par défaut. `tentatives_echec` et `verrouille_jusqu_a` servent au verrouillage après échecs de connexion. |
| `roles`                   | `Role`               | Rôles. `systeme = true` désigne un rôle livré par l'application et non supprimable.                                                                                                                                                                      |
| `permissions`             | `Permission`         | Permissions `module:action` (CHECK `^[a-z0-9-]+:[a-z0-9-]+$`).                                                                                                                                                                                           |
| `users_roles`             | `UserRole`           | Liaison utilisateur ↔ rôle (PK composite, CASCADE).                                                                                                                                                                                                      |
| `roles_permissions`       | `RolePermission`     | Liaison rôle ↔ permission (PK composite, CASCADE).                                                                                                                                                                                                       |
| `users_sites`             | `UserSite`           | Sites accessibles à un utilisateur, pour le filtrage par périmètre (PK composite, CASCADE).                                                                                                                                                              |
| `refresh_tokens`          | `RefreshToken`       | Jetons de rafraîchissement stockés **hachés**. La rotation est tracée par `remplace_par_id`.                                                                                                                                                             |
| `jetons_reinitialisation` | `PasswordResetToken` | Jetons de réinitialisation de mot de passe, hachés, à usage unique (`utilise_le`).                                                                                                                                                                       |

### Lieux

| Table           | Entité     | Rôle                                                                                               |
| --------------- | ---------- | -------------------------------------------------------------------------------------------------- |
| `sites`         | `Site`     | Sites géographiques. Code unique ; latitude et longitude bornées.                                  |
| `localisations` | `Location` | Bâtiment, étage… d'un site. Code unique par site.                                                  |
| `zones`         | `Zone`     | Zones d'une localisation. Code unique par localisation.                                            |
| `emplacements`  | `Place`    | Emplacements précis (bureau, salle, entrepôt…) d'une zone. Code unique par zone ; capacité `>= 0`. |

### Organisation

| Table                    | Entité                 | Rôle                                                                                                                      |
| ------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `services`               | `Department`           | Services, organisés en arbre (`parent_id`, CHECK `parent_id <> id`). `responsable_id` est une FK circulaire vers `users`. |
| `centres_couts`          | `CostCenter`           | Centres de coûts.                                                                                                         |
| `services_centres_couts` | `DepartmentCostCenter` | Liaison service ↔ centre de coûts ; **au plus un centre principal par service** (index unique partiel).                   |
| `fournisseurs`           | `Supplier`             | Fournisseurs.                                                                                                             |

### Référentiel et biens

| Table             | Entité          | Rôle                                                                                                                                                                                                                      |
| ----------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `famille_biens`   | `AssetFamily`   | Familles : nature IMMOBILIER, MOBILIER_EQUIPEMENT, MATERIEL_INFORMATIQUE, VEHICULE ou AUTRE.                                                                                                                              |
| `categorie_biens` | `AssetCategory` | Catégories d'une famille : préfixe de code unique (2 à 10 caractères), mode, durée et taux d'amortissement par défaut. Une catégorie non amortissable a obligatoirement le mode `NON_AMORTISSABLE`.                       |
| `biens_immos`     | `Asset`         | Table centrale des immobilisations : identification, affectation, état et statut, acquisition, amortissement, sortie, `attributs_specifiques` (jsonb), `version`. Un index trigramme (`pg_trgm`) porte sur `designation`. |
| `codes_barres`    | `Barcode`       | Codes-barres d'un bien. `valeur` est globalement unique. **Un seul code actif par bien** (index unique partiel). Un code inactif a forcément une date de désactivation.                                                   |
| `documents`       | `Document`      | Métadonnées des fichiers stockés : nom de stockage unique, type MIME, taille, empreinte SHA-256.                                                                                                                          |
| `biens_documents` | `AssetDocument` | Liaison bien ↔ document, avec `date_lien`.                                                                                                                                                                                |

### Transferts

| Table                     | Entité             | Rôle                                                                                                                                                                     |
| ------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `transferts_biens`        | `Transfer`         | En-tête de transfert, affectation ou retour : workflow BROUILLON → SOUMIS → VALIDE / REJETE → EXECUTE (ou ANNULE). Le valideur doit être différent du demandeur (CHECK). |
| `transferts_biens_lignes` | `TransferLine`     | Biens concernés, avec l'état et l'affectation au départ ; un bien au plus une fois par transfert.                                                                        |
| `transferts_documents`    | `TransferDocument` | Liaison transfert ↔ document.                                                                                                                                            |

### Inventaire

| Table                         | Entité              | Rôle                                                                                                                                                                                                                                |
| ----------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `campagnes_inventaire`        | `InventoryCampaign` | Campagnes PLANIFIEE → EN_COURS → CLOTUREE (ou ANNULEE), avec CHECK `date_fin >= date_debut`.                                                                                                                                        |
| `campagnes_perimetres`        | `CampaignScope`     | Périmètre : site, éventuellement une localisation, éventuellement une zone. Une zone exige une localisation. Un même périmètre ne figure qu'une fois par campagne (`NULLS NOT DISTINCT`).                                           |
| `campagnes_agents`            | `CampaignAgent`     | Agents et superviseurs, sur toute la campagne ou sur une zone (`NULLS NOT DISTINCT`).                                                                                                                                               |
| `campagnes_inventaire_lignes` | `InventoryLine`     | Résultat par bien : théorique ou constaté, statut de ligne, scan, photo. Une ligne au plus par bien et par campagne. Une ligne en **surplus** (bien inconnu) n'a pas de `bien_id` mais porte un `code_scanne`, unique par campagne. |
| `campagnes_documents`         | `CampaignDocument`  | Liaison campagne ↔ document (PV d'inventaire…).                                                                                                                                                                                     |

### Amortissement, audit, imports, paramètres

| Table                  | Entité              | Rôle                                                                                                                                                                 |
| ---------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `amortissements_biens` | `AssetDepreciation` | Plan ou historique annuel : un exercice au plus par bien (sur les lignes non supprimées), montants `>= 0`, période cohérente, `verrouille` pour un exercice clôturé. |
| `journal_audit_biens`  | `AssetAuditLog`     | Journal d'audit **en ajout seul** : un trigger refuse UPDATE, DELETE et TRUNCATE (SQLSTATE `AP001`). Il n'a pas de `updated_at` ni de suppression logique.           |
| `import_jobs`          | `ImportJob`         | Suivi des imports Excel (mode SIMULATION ou EXECUTION), avec compteurs et rapport d'erreurs en jsonb.                                                                |
| `parametres`           | `Setting`           | Paramètres applicatifs clé/valeur typés (jsonb) : devise, prorata, taille d'upload…                                                                                  |
| `sequences_codes`      | `CodeSequence`      | Compteurs de génération des codes (codes biens, références de transfert…), incrémentés sous verrou de ligne.                                                         |

## 3. Objets créés manuellement dans la migration

TypeORM ne sait pas générer ces objets depuis les entités. Ils sont écrits à la main dans
la migration et déclarés sur les entités avec `@Index(..., { synchronize: false })`, pour
que `npm run migration:check` ne les signale pas comme des écarts.

| Objet                     | Définition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extension                 | `pg_trgm`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Unicités soft delete (19) | `uq_users_email`, `uq_users_matricule`, `uq_roles_code`, `uq_permissions_code`, `uq_sites_code`, `uq_localisations_site_id_code`, `uq_zones_localisation_id_code`, `uq_emplacements_zone_id_code`, `uq_services_code`, `uq_centres_couts_code`, `uq_fournisseurs_code`, `uq_famille_biens_code`, `uq_categorie_biens_code`, `uq_biens_immos_code_bien`, `uq_documents_nom_stockage`, `uq_transferts_biens_reference`, `uq_campagnes_inventaire_code`, `uq_amortissements_biens_bien_id_exercice`, `uq_parametres_cle` — tous `WHERE deleted_at IS NULL`, avec `lower(...)` pour les codes, e-mails et matricules. |
| Code-barres actif         | `uq_codes_barres_bien_id_actif` : `(bien_id) WHERE actif = true AND deleted_at IS NULL`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Lignes d'inventaire       | `uq_campagnes_inventaire_lignes_campagne_id_bien_id` : `WHERE bien_id IS NOT NULL` ; `uq_campagnes_inventaire_lignes_campagne_id_code_scanne` : `WHERE bien_id IS NULL`                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Centre principal          | `uq_services_centres_couts_principal` : `(service_id) WHERE principal = true`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `NULLS NOT DISTINCT`      | `uq_campagnes_perimetres_perimetre`, `uq_campagnes_agents_campagne_id_user_id_zone_id`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Recherche plein texte     | `idx_biens_immos_designation_trgm` : `gin (designation gin_trgm_ops)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Historique d'audit        | `idx_journal_audit_biens_bien_id_created_at` : `(bien_id, created_at DESC)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Ajout seul                | Fonction `journal_audit_biens_append_only()`, triggers `trg_journal_audit_biens_append_only` (BEFORE UPDATE OR DELETE, FOR EACH ROW) et `trg_journal_audit_biens_no_truncate` (BEFORE TRUNCATE)                                                                                                                                                                                                                                                                                                                                                                                                                   |
| FK circulaires            | `fk_users_service_id` et `fk_services_responsable_id`, ajoutées après la création des deux tables, en `DEFERRABLE INITIALLY DEFERRED`. On peut ainsi créer dans la même transaction un service et son responsable qui y est rattaché.                                                                                                                                                                                                                                                                                                                                                                             |

Le `down()` supprime ces objets dans l'ordre inverse, puis les tables, puis l'extension.
Le test `test/migrations.e2e-spec.ts` vérifie l'enchaînement run → revert → run sur une
base vide.

## 4. Contraintes CHECK (53)

| Table                         | Règles                                                                                                                                                                                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `amortissements_biens`        | exercice entre 1900 et 2999 ; mode LINEAIRE ou DEGRESSIF ; montants `>= 0` ; `date_fin_periode >= date_debut_periode`                                                                                                                                          |
| `biens_immos`                 | `valeur_acquisition >= 0` ; `0 <= valeur_residuelle <= valeur_acquisition` ; `valeur_cession >= 0` ; taux de 0 à 100 ; durée `> 0` ; coefficient dégressif `> 0` ; devise `^[A-Z]{3}$` ; enums `etat`, `statut`, `mode_amortissement` ; `bien_parent_id <> id` |
| `campagnes_agents`            | `role_campagne` AGENT ou SUPERVISEUR                                                                                                                                                                                                                           |
| `campagnes_inventaire`        | `date_fin >= date_debut` ; enum `statut`                                                                                                                                                                                                                       |
| `campagnes_inventaire_lignes` | enums `etat_constate` et `statut_ligne` ; ligne sans bien ⇒ `statut_ligne = 'SURPLUS'` et `code_scanne` renseigné                                                                                                                                              |
| `campagnes_perimetres`        | `zone_id IS NULL OR localisation_id IS NOT NULL`                                                                                                                                                                                                               |
| `categorie_biens`             | préfixe `^[A-Z0-9]{1,10}$` ; enum du mode ; durée `> 0` ; taux de 0 à 100 ; `amortissable OR mode = 'NON_AMORTISSABLE'`                                                                                                                                        |
| `codes_barres`                | type CODE128, QR ou EAN13 ; `actif OR desactive_le IS NOT NULL`                                                                                                                                                                                                |
| `documents`                   | `taille_octets >= 0` ; `hash_sha256 ~ '^[a-f0-9]{64}$'` ; enum `type_document`                                                                                                                                                                                 |
| `emplacements`                | `capacite >= 0` ; enum `type`                                                                                                                                                                                                                                  |
| `famille_biens`               | enum `nature`                                                                                                                                                                                                                                                  |
| `import_jobs`                 | compteurs `>= 0` ; enums `type`, `statut` et `mode`                                                                                                                                                                                                            |
| `journal_audit_biens`         | enum `action`                                                                                                                                                                                                                                                  |
| `localisations`               | enum `type` (BATIMENT, ETAGE, AUTRE)                                                                                                                                                                                                                           |
| `parametres`                  | clé `^[a-z0-9_]+$` ; enum `type` (STRING, NUMBER, BOOLEAN, JSON)                                                                                                                                                                                               |
| `permissions`                 | code `module:action`                                                                                                                                                                                                                                           |
| `sequences_codes`             | `derniere_valeur >= 0`                                                                                                                                                                                                                                         |
| `services`                    | `parent_id <> id`                                                                                                                                                                                                                                              |
| `sites`                       | latitude de -90 à 90 ; longitude de -180 à 180                                                                                                                                                                                                                 |
| `transferts_biens`            | enums `type` et `statut` ; `valideur_id <> demandeur_id`                                                                                                                                                                                                       |
| `transferts_biens_lignes`     | enum `etat_au_depart`                                                                                                                                                                                                                                          |
| `users`                       | `tentatives_echec >= 0`                                                                                                                                                                                                                                        |

## 5. Diagramme entité-relation

Notation : `||--o{` désigne une FK obligatoire, `|o--o{` une FK facultative. Le libellé
de chaque relation est la colonne FK. `PK,FK` marque une clé composite de table de
liaison, et `UK` une colonne unique (index sur la colonne seule). Les unicités sur
`lower(...)` sont détaillées en section 3. `numeric(18-2)` se lit `numeric(18,2)`, car
Mermaid n'accepte pas la virgule.

```mermaid
erDiagram
    biens_immos ||--o{ amortissements_biens : "bien_id"
    biens_immos ||--o{ biens_documents : "bien_id"
    biens_immos |o--o{ biens_immos : "bien_parent_id"
    biens_immos |o--o{ campagnes_inventaire_lignes : "bien_id"
    biens_immos ||--o{ codes_barres : "bien_id"
    biens_immos ||--o{ journal_audit_biens : "bien_id"
    biens_immos ||--o{ transferts_biens_lignes : "bien_id"
    campagnes_inventaire ||--o{ campagnes_agents : "campagne_id"
    campagnes_inventaire ||--o{ campagnes_documents : "campagne_id"
    campagnes_inventaire ||--o{ campagnes_inventaire_lignes : "campagne_id"
    campagnes_inventaire ||--o{ campagnes_perimetres : "campagne_id"
    categorie_biens ||--o{ biens_immos : "categorie_id"
    centres_couts |o--o{ biens_immos : "centre_cout_id"
    centres_couts ||--o{ services_centres_couts : "centre_cout_id"
    documents ||--o{ biens_documents : "document_id"
    documents ||--o{ campagnes_documents : "document_id"
    documents |o--o{ campagnes_inventaire_lignes : "photo_document_id"
    documents ||--o{ transferts_documents : "document_id"
    emplacements |o--o{ biens_immos : "emplacement_id"
    emplacements |o--o{ campagnes_inventaire_lignes : "emplacement_constate_id"
    emplacements |o--o{ campagnes_inventaire_lignes : "emplacement_theorique_id"
    emplacements |o--o{ transferts_biens : "emplacement_destination_id"
    emplacements |o--o{ transferts_biens_lignes : "emplacement_source_id"
    famille_biens ||--o{ categorie_biens : "famille_id"
    fournisseurs |o--o{ biens_immos : "fournisseur_id"
    localisations |o--o{ campagnes_perimetres : "localisation_id"
    localisations ||--o{ zones : "localisation_id"
    permissions ||--o{ roles_permissions : "permission_id"
    refresh_tokens |o--o{ refresh_tokens : "remplace_par_id"
    roles ||--o{ roles_permissions : "role_id"
    roles ||--o{ users_roles : "role_id"
    services |o--o{ biens_immos : "service_id"
    services |o--o{ services : "parent_id"
    services ||--o{ services_centres_couts : "service_id"
    services |o--o{ transferts_biens : "service_destination_id"
    services |o--o{ transferts_biens : "service_source_id"
    services |o--o{ transferts_biens_lignes : "service_source_id"
    services |o--o{ users : "service_id"
    sites ||--o{ campagnes_perimetres : "site_id"
    sites ||--o{ localisations : "site_id"
    sites |o--o{ services : "site_id"
    sites ||--o{ users_sites : "site_id"
    transferts_biens ||--o{ transferts_biens_lignes : "transfert_id"
    transferts_biens ||--o{ transferts_documents : "transfert_id"
    users |o--o{ amortissements_biens : "calcule_par"
    users |o--o{ biens_immos : "responsable_id"
    users ||--o{ campagnes_agents : "user_id"
    users |o--o{ campagnes_inventaire : "cloture_par"
    users ||--o{ campagnes_inventaire : "responsable_id"
    users |o--o{ campagnes_inventaire_lignes : "scanne_par"
    users ||--o{ documents : "uploaded_by"
    users ||--o{ import_jobs : "lance_par"
    users ||--o{ jetons_reinitialisation : "user_id"
    users |o--o{ journal_audit_biens : "user_id"
    users ||--o{ refresh_tokens : "user_id"
    users |o--o{ services : "responsable_id"
    users ||--o{ transferts_biens : "demandeur_id"
    users |o--o{ transferts_biens : "responsable_destination_id"
    users |o--o{ transferts_biens : "valideur_id"
    users |o--o{ transferts_biens_lignes : "responsable_source_id"
    users ||--o{ users_roles : "user_id"
    users ||--o{ users_sites : "user_id"
    zones |o--o{ campagnes_agents : "zone_id"
    zones |o--o{ campagnes_perimetres : "zone_id"
    zones ||--o{ emplacements : "zone_id"
    amortissements_biens {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        uuid bien_id FK
        integer exercice
        date date_debut_periode
        date date_fin_periode
        numeric(18-2) base_amortissable
        numeric(18-2) dotation
        numeric(18-2) cumul_amortissements
        numeric(18-2) valeur_nette_comptable
        varchar(20) mode
        timestamptz calcule_le
        uuid calcule_par FK
        boolean verrouille
    }
    biens_documents {
        uuid bien_id PK,FK
        uuid document_id PK,FK
        timestamptz date_lien
    }
    biens_immos {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(40) code_bien
        varchar(255) designation
        text description
        uuid categorie_id FK
        uuid emplacement_id FK
        uuid service_id FK
        uuid centre_cout_id FK
        uuid responsable_id FK
        uuid bien_parent_id FK
        varchar(20) etat
        varchar(20) statut
        varchar(100) marque
        varchar(100) modele
        varchar(100) numero_serie
        uuid fournisseur_id FK
        varchar(50) numero_facture
        varchar(50) numero_bon_commande
        date date_acquisition
        date date_mise_en_service
        numeric(18-2) valeur_acquisition
        character(3) devise
        numeric(18-2) valeur_residuelle
        varchar(20) mode_amortissement
        integer duree_amortissement_mois
        numeric(7-4) taux_amortissement
        numeric(5-2) coefficient_degressif
        date garantie_fin
        date date_sortie
        varchar(500) motif_sortie
        numeric(18-2) valeur_cession
        jsonb attributs_specifiques
        integer version
    }
    campagnes_agents {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        uuid campagne_id FK
        uuid user_id FK
        uuid zone_id FK
        varchar(20) role_campagne
    }
    campagnes_documents {
        uuid campagne_id PK,FK
        uuid document_id PK,FK
    }
    campagnes_inventaire {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) code
        varchar(200) libelle
        text description
        date date_debut
        date date_fin
        varchar(20) statut
        uuid responsable_id FK
        timestamptz date_cloture
        uuid cloture_par FK
        integer version
    }
    campagnes_inventaire_lignes {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        uuid campagne_id FK
        uuid bien_id FK
        varchar(255) code_scanne
        uuid emplacement_theorique_id FK
        uuid emplacement_constate_id FK
        varchar(20) etat_constate
        varchar(20) statut_ligne
        uuid scanne_par FK
        timestamptz scanne_le
        boolean ecart_valide
        text commentaire
        uuid photo_document_id FK
    }
    campagnes_perimetres {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        uuid campagne_id FK
        uuid site_id FK
        uuid localisation_id FK
        uuid zone_id FK
    }
    categorie_biens {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) code
        varchar(150) libelle
        uuid famille_id FK
        varchar(10) prefixe_code
        boolean amortissable
        varchar(20) mode_amortissement_defaut
        integer duree_amortissement_defaut_mois
        numeric(7-4) taux_defaut
    }
    centres_couts {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) code
        varchar(150) libelle
        boolean actif
    }
    codes_barres {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        uuid bien_id FK
        varchar(255) valeur UK
        varchar(10) type
        boolean actif
        timestamptz genere_le
        timestamptz desactive_le
        varchar(255) motif_desactivation
    }
    documents {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(255) nom_original
        varchar(255) nom_stockage UK
        varchar(500) chemin
        varchar(100) mime_type
        integer taille_octets
        character(64) hash_sha256
        varchar(20) type_document
        text description
        uuid uploaded_by FK
    }
    emplacements {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) code
        varchar(150) nom
        varchar(20) type
        uuid zone_id FK
        integer capacite
    }
    famille_biens {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) code
        varchar(150) libelle
        text description
        varchar(30) nature
    }
    fournisseurs {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) code
        varchar(200) raison_sociale
        varchar(150) contact_nom
        varchar(30) telephone
        varchar(150) email
        varchar(255) adresse
        boolean actif
    }
    import_jobs {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(20) type
        varchar(255) nom_fichier
        varchar(20) statut
        integer total_lignes
        integer lignes_ok
        integer lignes_erreur
        jsonb rapport_erreurs
        varchar(20) mode
        uuid lance_par FK
        timestamptz termine_le
    }
    jetons_reinitialisation {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        uuid user_id FK
        varchar(255) token_hash UK
        timestamptz expires_at
        timestamptz utilise_le
        varchar(45) ip
        varchar(500) user_agent
    }
    journal_audit_biens {
        uuid id PK
        uuid bien_id FK
        uuid user_id FK
        varchar(30) action
        jsonb anciennes_valeurs
        jsonb nouvelles_valeurs
        text[] champs_modifies
        varchar(100) reference_externe
        varchar(45) ip
        varchar(500) user_agent
        timestamptz created_at
    }
    localisations {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) code
        varchar(150) nom
        varchar(20) type
        uuid site_id FK
    }
    parametres {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(100) cle UK
        jsonb valeur
        varchar(10) type
        text description
        boolean modifiable
    }
    permissions {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(100) code
        varchar(150) libelle
        varchar(50) module
    }
    refresh_tokens {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        uuid user_id FK
        varchar(255) token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
        uuid remplace_par_id FK
        varchar(45) ip
        varchar(500) user_agent
    }
    roles {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(50) code
        varchar(150) libelle
        text description
        boolean systeme
    }
    roles_permissions {
        uuid role_id PK,FK
        uuid permission_id PK,FK
    }
    sequences_codes {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        varchar(100) cle UK
        integer derniere_valeur
    }
    services {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) code
        varchar(150) nom
        uuid parent_id FK
        uuid responsable_id FK
        uuid site_id FK
        boolean actif
    }
    services_centres_couts {
        uuid service_id PK,FK
        uuid centre_cout_id PK,FK
        boolean principal
    }
    sites {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) code
        varchar(150) nom
        varchar(255) adresse
        varchar(100) ville
        varchar(100) pays
        numeric(9-6) latitude
        numeric(9-6) longitude
        boolean actif
    }
    transferts_biens {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) reference
        varchar(20) type
        varchar(20) statut
        uuid service_source_id FK
        uuid service_destination_id FK
        uuid emplacement_destination_id FK
        uuid responsable_destination_id FK
        text motif
        uuid demandeur_id FK
        uuid valideur_id FK
        timestamptz date_demande
        timestamptz date_validation
        timestamptz date_execution
        text commentaire_validation
        integer version
    }
    transferts_biens_lignes {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        uuid transfert_id FK
        uuid bien_id FK
        uuid emplacement_source_id FK
        uuid service_source_id FK
        uuid responsable_source_id FK
        varchar(20) etat_au_depart
        text observation
    }
    transferts_documents {
        uuid transfert_id PK,FK
        uuid document_id PK,FK
    }
    users {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) matricule
        varchar(100) nom
        varchar(100) prenom
        varchar(150) email
        varchar(30) telephone
        varchar(255) mot_de_passe_hash
        uuid service_id FK
        boolean actif
        boolean doit_changer_mdp
        timestamptz derniere_connexion
        integer tentatives_echec
        timestamptz verrouille_jusqu_a
    }
    users_roles {
        uuid user_id PK,FK
        uuid role_id PK,FK
    }
    users_sites {
        uuid user_id PK,FK
        uuid site_id PK,FK
    }
    zones {
        uuid id PK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by
        uuid updated_by
        timestamptz deleted_at
        varchar(30) code
        varchar(150) nom
        uuid localisation_id FK
    }
```

## 6. Faire évoluer le schéma

1. Modifier ou ajouter les entités dans `src/modules/<domaine>/entities/` et les référencer
   dans `src/database/entities.ts`.
2. Générer la migration : `npm run migration:generate -- src/database/migrations/<Nom>`.
3. Ajouter à la main les objets que TypeORM ne génère pas (index partiels ou sur
   expression, triggers…), les déclarer sur l'entité avec `synchronize: false`, et écrire
   un `down()` complet.
4. Vérifier : `npm run migration:run`, `npm run migration:revert`,
   `npm run migration:run`, `npm run migration:check` (aucun écart attendu), puis
   `npm run test:e2e`.
5. Mettre à jour ce document et `ASSUMPTIONS.md`.
