import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Objects TypeORM cannot generate from entity metadata. Each one is declared on its
 * entity with `@Index(name, { synchronize: false })` so that schema diffs ignore it.
 */
const MANUAL_INDEXES: ReadonlyArray<{ name: string; sql: string }> = [
  // Soft delete (section 3.3): uniqueness only among non-deleted rows; codes are case-insensitive (7.5).
  {
    name: 'uq_users_email',
    sql: `CREATE UNIQUE INDEX "uq_users_email" ON "users" (lower("email")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_users_matricule',
    sql: `CREATE UNIQUE INDEX "uq_users_matricule" ON "users" (lower("matricule")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_roles_code',
    sql: `CREATE UNIQUE INDEX "uq_roles_code" ON "roles" (lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_permissions_code',
    sql: `CREATE UNIQUE INDEX "uq_permissions_code" ON "permissions" (lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_sites_code',
    sql: `CREATE UNIQUE INDEX "uq_sites_code" ON "sites" (lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_localisations_site_id_code',
    sql: `CREATE UNIQUE INDEX "uq_localisations_site_id_code" ON "localisations" ("site_id", lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_zones_localisation_id_code',
    sql: `CREATE UNIQUE INDEX "uq_zones_localisation_id_code" ON "zones" ("localisation_id", lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_emplacements_zone_id_code',
    sql: `CREATE UNIQUE INDEX "uq_emplacements_zone_id_code" ON "emplacements" ("zone_id", lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_services_code',
    sql: `CREATE UNIQUE INDEX "uq_services_code" ON "services" (lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_centres_couts_code',
    sql: `CREATE UNIQUE INDEX "uq_centres_couts_code" ON "centres_couts" (lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_fournisseurs_code',
    sql: `CREATE UNIQUE INDEX "uq_fournisseurs_code" ON "fournisseurs" (lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_famille_biens_code',
    sql: `CREATE UNIQUE INDEX "uq_famille_biens_code" ON "famille_biens" (lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_categorie_biens_code',
    sql: `CREATE UNIQUE INDEX "uq_categorie_biens_code" ON "categorie_biens" (lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_biens_immos_code_bien',
    sql: `CREATE UNIQUE INDEX "uq_biens_immos_code_bien" ON "biens_immos" (lower("code_bien")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_documents_nom_stockage',
    sql: `CREATE UNIQUE INDEX "uq_documents_nom_stockage" ON "documents" ("nom_stockage") WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_transferts_biens_reference',
    sql: `CREATE UNIQUE INDEX "uq_transferts_biens_reference" ON "transferts_biens" (lower("reference")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_campagnes_inventaire_code',
    sql: `CREATE UNIQUE INDEX "uq_campagnes_inventaire_code" ON "campagnes_inventaire" (lower("code")) WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_amortissements_biens_bien_id_exercice',
    sql: `CREATE UNIQUE INDEX "uq_amortissements_biens_bien_id_exercice" ON "amortissements_biens" ("bien_id", "exercice") WHERE "deleted_at" IS NULL`,
  },
  {
    name: 'uq_parametres_cle',
    sql: `CREATE UNIQUE INDEX "uq_parametres_cle" ON "parametres" ("cle") WHERE "deleted_at" IS NULL`,
  },
  // Business partial uniqueness.
  {
    name: 'uq_codes_barres_bien_id_actif',
    sql: `CREATE UNIQUE INDEX "uq_codes_barres_bien_id_actif" ON "codes_barres" ("bien_id") WHERE "actif" = true AND "deleted_at" IS NULL`,
  },
  {
    name: 'uq_campagnes_inventaire_lignes_campagne_id_bien_id',
    sql: `CREATE UNIQUE INDEX "uq_campagnes_inventaire_lignes_campagne_id_bien_id" ON "campagnes_inventaire_lignes" ("campagne_id", "bien_id") WHERE "bien_id" IS NOT NULL`,
  },
  {
    name: 'uq_campagnes_inventaire_lignes_campagne_id_code_scanne',
    sql: `CREATE UNIQUE INDEX "uq_campagnes_inventaire_lignes_campagne_id_code_scanne" ON "campagnes_inventaire_lignes" ("campagne_id", "code_scanne") WHERE "bien_id" IS NULL`,
  },
  {
    name: 'uq_services_centres_couts_principal',
    sql: `CREATE UNIQUE INDEX "uq_services_centres_couts_principal" ON "services_centres_couts" ("service_id") WHERE "principal" = true`,
  },
  // Uniqueness over nullable columns: NULL values must collide (PostgreSQL >= 15).
  {
    name: 'uq_campagnes_perimetres_perimetre',
    sql: `CREATE UNIQUE INDEX "uq_campagnes_perimetres_perimetre" ON "campagnes_perimetres" ("campagne_id", "site_id", "localisation_id", "zone_id") NULLS NOT DISTINCT`,
  },
  {
    name: 'uq_campagnes_agents_campagne_id_user_id_zone_id',
    sql: `CREATE UNIQUE INDEX "uq_campagnes_agents_campagne_id_user_id_zone_id" ON "campagnes_agents" ("campagne_id", "user_id", "zone_id") NULLS NOT DISTINCT`,
  },
  // Full-text-like search on designation and audit history ordering.
  {
    name: 'idx_biens_immos_designation_trgm',
    sql: `CREATE INDEX "idx_biens_immos_designation_trgm" ON "biens_immos" USING gin ("designation" gin_trgm_ops)`,
  },
  {
    name: 'idx_journal_audit_biens_bien_id_created_at',
    sql: `CREATE INDEX "idx_journal_audit_biens_bien_id_created_at" ON "journal_audit_biens" ("bien_id", "created_at" DESC)`,
  },
];

export class InitialSchema1795566807464 implements MigrationInterface {
  name = 'InitialSchema1795566807464';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pg_trgm"`);
    await queryRunner.query(`
            CREATE TABLE "famille_biens" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(30) NOT NULL,
                "libelle" character varying(150) NOT NULL,
                "description" text,
                "nature" character varying(30) NOT NULL,
                CONSTRAINT "chk_famille_biens_nature" CHECK (
                    "nature" IN (
                        'IMMOBILIER',
                        'MOBILIER_EQUIPEMENT',
                        'MATERIEL_INFORMATIQUE',
                        'VEHICULE',
                        'AUTRE'
                    )
                ),
                CONSTRAINT "pk_famille_biens" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "categorie_biens" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(30) NOT NULL,
                "libelle" character varying(150) NOT NULL,
                "famille_id" uuid NOT NULL,
                "prefixe_code" character varying(10) NOT NULL,
                "amortissable" boolean NOT NULL DEFAULT true,
                "mode_amortissement_defaut" character varying(20) NOT NULL DEFAULT 'LINEAIRE',
                "duree_amortissement_defaut_mois" integer,
                "taux_defaut" numeric(7, 4),
                CONSTRAINT "chk_categorie_biens_amortissable_mode" CHECK (
                    "amortissable"
                    OR "mode_amortissement_defaut" = 'NON_AMORTISSABLE'
                ),
                CONSTRAINT "chk_categorie_biens_taux_defaut" CHECK (
                    "taux_defaut" >= 0
                    AND "taux_defaut" <= 100
                ),
                CONSTRAINT "chk_categorie_biens_duree_defaut" CHECK ("duree_amortissement_defaut_mois" > 0),
                CONSTRAINT "chk_categorie_biens_mode_amortissement_defaut" CHECK (
                    "mode_amortissement_defaut" IN ('LINEAIRE', 'DEGRESSIF', 'NON_AMORTISSABLE')
                ),
                CONSTRAINT "chk_categorie_biens_prefixe_code" CHECK ("prefixe_code" ~ '^[A-Z0-9]{1,10}$'),
                CONSTRAINT "pk_categorie_biens" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_categorie_biens_famille_id" ON "categorie_biens" ("famille_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "sites" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(30) NOT NULL,
                "nom" character varying(150) NOT NULL,
                "adresse" character varying(255),
                "ville" character varying(100),
                "pays" character varying(100),
                "latitude" numeric(9, 6),
                "longitude" numeric(9, 6),
                "actif" boolean NOT NULL DEFAULT true,
                CONSTRAINT "chk_sites_longitude" CHECK (
                    "longitude" BETWEEN -180 AND 180
                ),
                CONSTRAINT "chk_sites_latitude" CHECK (
                    "latitude" BETWEEN -90 AND 90
                ),
                CONSTRAINT "pk_sites" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "services" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(30) NOT NULL,
                "nom" character varying(150) NOT NULL,
                "parent_id" uuid,
                "responsable_id" uuid,
                "site_id" uuid,
                "actif" boolean NOT NULL DEFAULT true,
                CONSTRAINT "chk_services_parent_id" CHECK ("parent_id" <> "id"),
                CONSTRAINT "pk_services" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_services_parent_id" ON "services" ("parent_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_services_responsable_id" ON "services" ("responsable_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_services_site_id" ON "services" ("site_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "users" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "matricule" character varying(30),
                "nom" character varying(100) NOT NULL,
                "prenom" character varying(100) NOT NULL,
                "email" character varying(150) NOT NULL,
                "telephone" character varying(30),
                "mot_de_passe_hash" character varying(255) NOT NULL,
                "service_id" uuid,
                "actif" boolean NOT NULL DEFAULT true,
                "doit_changer_mdp" boolean NOT NULL DEFAULT true,
                "derniere_connexion" TIMESTAMP WITH TIME ZONE,
                "tentatives_echouees" integer NOT NULL DEFAULT '0',
                "verrouille_jusqu_a" TIMESTAMP WITH TIME ZONE,
                CONSTRAINT "chk_users_tentatives_echouees" CHECK ("tentatives_echouees" >= 0),
                CONSTRAINT "pk_users" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_users_service_id" ON "users" ("service_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "documents" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "nom_original" character varying(255) NOT NULL,
                "nom_stockage" character varying(255) NOT NULL,
                "chemin" character varying(500) NOT NULL,
                "mime_type" character varying(100) NOT NULL,
                "taille_octets" integer NOT NULL,
                "hash_sha256" character(64) NOT NULL,
                "type_document" character varying(20) NOT NULL DEFAULT 'AUTRE',
                "description" text,
                "uploaded_by" uuid NOT NULL,
                CONSTRAINT "chk_documents_hash_sha256" CHECK ("hash_sha256" ~ '^[a-f0-9]{64}$'),
                CONSTRAINT "chk_documents_taille_octets" CHECK ("taille_octets" >= 0),
                CONSTRAINT "chk_documents_type_document" CHECK (
                    "type_document" IN (
                        'FACTURE',
                        'BON_LIVRAISON',
                        'GARANTIE',
                        'PV_RECEPTION',
                        'PHOTO',
                        'CONTRAT',
                        'AUTRE'
                    )
                ),
                CONSTRAINT "pk_documents" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_documents_hash_sha256" ON "documents" ("hash_sha256")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_documents_uploaded_by" ON "documents" ("uploaded_by")
        `);
    await queryRunner.query(`
            CREATE TABLE "centres_couts" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(30) NOT NULL,
                "libelle" character varying(150) NOT NULL,
                "actif" boolean NOT NULL DEFAULT true,
                CONSTRAINT "pk_centres_couts" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "localisations" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(30) NOT NULL,
                "nom" character varying(150) NOT NULL,
                "type" character varying(20) NOT NULL DEFAULT 'BATIMENT',
                "site_id" uuid NOT NULL,
                CONSTRAINT "chk_localisations_type" CHECK ("type" IN ('BATIMENT', 'ETAGE', 'AUTRE')),
                CONSTRAINT "pk_localisations" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_localisations_site_id" ON "localisations" ("site_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "zones" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(30) NOT NULL,
                "nom" character varying(150) NOT NULL,
                "localisation_id" uuid NOT NULL,
                CONSTRAINT "pk_zones" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_zones_localisation_id" ON "zones" ("localisation_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "emplacements" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(30) NOT NULL,
                "nom" character varying(150) NOT NULL,
                "type" character varying(20) NOT NULL DEFAULT 'BUREAU',
                "zone_id" uuid NOT NULL,
                "capacite" integer,
                CONSTRAINT "chk_emplacements_capacite" CHECK ("capacite" >= 0),
                CONSTRAINT "chk_emplacements_type" CHECK (
                    "type" IN (
                        'BUREAU',
                        'SALLE',
                        'ENTREPOT',
                        'ATELIER',
                        'LOCAL_TECHNIQUE',
                        'AUTRE'
                    )
                ),
                CONSTRAINT "pk_emplacements" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_emplacements_zone_id" ON "emplacements" ("zone_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "fournisseurs" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(30) NOT NULL,
                "raison_sociale" character varying(200) NOT NULL,
                "contact_nom" character varying(150),
                "telephone" character varying(30),
                "email" character varying(150),
                "adresse" character varying(255),
                "actif" boolean NOT NULL DEFAULT true,
                CONSTRAINT "pk_fournisseurs" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "biens_immos" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code_bien" character varying(40) NOT NULL,
                "designation" character varying(255) NOT NULL,
                "description" text,
                "categorie_id" uuid NOT NULL,
                "emplacement_id" uuid,
                "service_id" uuid,
                "centre_cout_id" uuid,
                "responsable_id" uuid,
                "bien_parent_id" uuid,
                "etat" character varying(20) NOT NULL DEFAULT 'NEUF',
                "statut" character varying(20) NOT NULL DEFAULT 'EN_STOCK',
                "marque" character varying(100),
                "modele" character varying(100),
                "numero_serie" character varying(100),
                "fournisseur_id" uuid,
                "numero_facture" character varying(50),
                "numero_bon_commande" character varying(50),
                "date_acquisition" date NOT NULL,
                "date_mise_en_service" date,
                "valeur_acquisition" numeric(18, 2) NOT NULL,
                "devise" character(3) NOT NULL,
                "valeur_residuelle" numeric(18, 2) NOT NULL DEFAULT '0',
                "mode_amortissement" character varying(20) NOT NULL,
                "duree_amortissement_mois" integer,
                "taux_amortissement" numeric(7, 4),
                "coefficient_degressif" numeric(5, 2),
                "garantie_fin" date,
                "date_sortie" date,
                "motif_sortie" character varying(500),
                "valeur_cession" numeric(18, 2),
                "attributs_specifiques" jsonb NOT NULL DEFAULT '{}',
                "version" integer NOT NULL DEFAULT '1',
                CONSTRAINT "chk_biens_immos_bien_parent_id" CHECK ("bien_parent_id" <> "id"),
                CONSTRAINT "chk_biens_immos_devise" CHECK ("devise" ~ '^[A-Z]{3}$'),
                CONSTRAINT "chk_biens_immos_coefficient_degressif" CHECK ("coefficient_degressif" > 0),
                CONSTRAINT "chk_biens_immos_taux_amortissement" CHECK (
                    "taux_amortissement" >= 0
                    AND "taux_amortissement" <= 100
                ),
                CONSTRAINT "chk_biens_immos_duree_amortissement" CHECK ("duree_amortissement_mois" > 0),
                CONSTRAINT "chk_biens_immos_valeur_cession" CHECK ("valeur_cession" >= 0),
                CONSTRAINT "chk_biens_immos_valeur_residuelle" CHECK (
                    "valeur_residuelle" >= 0
                    AND "valeur_residuelle" <= "valeur_acquisition"
                ),
                CONSTRAINT "chk_biens_immos_valeur_acquisition" CHECK ("valeur_acquisition" >= 0),
                CONSTRAINT "chk_biens_immos_mode_amortissement" CHECK (
                    "mode_amortissement" IN ('LINEAIRE', 'DEGRESSIF', 'NON_AMORTISSABLE')
                ),
                CONSTRAINT "chk_biens_immos_statut" CHECK (
                    "statut" IN (
                        'EN_STOCK',
                        'EN_SERVICE',
                        'EN_MAINTENANCE',
                        'CEDE',
                        'MIS_AU_REBUT',
                        'PERDU',
                        'VOLE'
                    )
                ),
                CONSTRAINT "chk_biens_immos_etat" CHECK (
                    "etat" IN (
                        'NEUF',
                        'BON',
                        'USAGE',
                        'DEFECTUEUX',
                        'HORS_SERVICE'
                    )
                ),
                CONSTRAINT "pk_biens_immos" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_biens_immos_categorie_id" ON "biens_immos" ("categorie_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_biens_immos_emplacement_id" ON "biens_immos" ("emplacement_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_biens_immos_service_id" ON "biens_immos" ("service_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_biens_immos_centre_cout_id" ON "biens_immos" ("centre_cout_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_biens_immos_responsable_id" ON "biens_immos" ("responsable_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_biens_immos_bien_parent_id" ON "biens_immos" ("bien_parent_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_biens_immos_statut" ON "biens_immos" ("statut")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_biens_immos_numero_serie" ON "biens_immos" ("numero_serie")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_biens_immos_fournisseur_id" ON "biens_immos" ("fournisseur_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "biens_documents" (
                "bien_id" uuid NOT NULL,
                "document_id" uuid NOT NULL,
                "date_lien" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "pk_biens_documents" PRIMARY KEY ("bien_id", "document_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_biens_documents_document_id" ON "biens_documents" ("document_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "journal_audit_biens" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "bien_id" uuid NOT NULL,
                "user_id" uuid,
                "action" character varying(30) NOT NULL,
                "anciennes_valeurs" jsonb,
                "nouvelles_valeurs" jsonb,
                "champs_modifies" text array,
                "reference_externe" character varying(100),
                "ip" character varying(45),
                "user_agent" character varying(500),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "chk_journal_audit_biens_action" CHECK (
                    "action" IN (
                        'CREATION',
                        'MODIFICATION',
                        'SUPPRESSION',
                        'RESTAURATION',
                        'TRANSFERT',
                        'CHANGEMENT_STATUT',
                        'SORTIE',
                        'AJOUT_DOCUMENT',
                        'RETRAIT_DOCUMENT',
                        'GENERATION_CODE_BARRE',
                        'INVENTAIRE',
                        'AMORTISSEMENT',
                        'IMPORT'
                    )
                ),
                CONSTRAINT "pk_journal_audit_biens" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_journal_audit_biens_user_id" ON "journal_audit_biens" ("user_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_journal_audit_biens_action" ON "journal_audit_biens" ("action")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_journal_audit_biens_reference_externe" ON "journal_audit_biens" ("reference_externe")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_journal_audit_biens_created_at" ON "journal_audit_biens" ("created_at")
        `);
    await queryRunner.query(`
            CREATE TABLE "jetons_reinitialisation" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "user_id" uuid NOT NULL,
                "jeton_hash" character varying(255) NOT NULL,
                "expire_le" TIMESTAMP WITH TIME ZONE NOT NULL,
                "utilise_le" TIMESTAMP WITH TIME ZONE,
                "ip" character varying(45),
                "user_agent" character varying(500),
                CONSTRAINT "pk_jetons_reinitialisation" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_jetons_reinitialisation_user_id" ON "jetons_reinitialisation" ("user_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_jetons_reinitialisation_jeton_hash" ON "jetons_reinitialisation" ("jeton_hash")
        `);
    await queryRunner.query(`
            CREATE TABLE "refresh_tokens" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "user_id" uuid NOT NULL,
                "token_hash" character varying(255) NOT NULL,
                "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "revoked_at" TIMESTAMP WITH TIME ZONE,
                "remplace_par_id" uuid,
                "ip" character varying(45),
                "user_agent" character varying(500),
                CONSTRAINT "pk_refresh_tokens" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_refresh_tokens_user_id" ON "refresh_tokens" ("user_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_refresh_tokens_token_hash" ON "refresh_tokens" ("token_hash")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_refresh_tokens_remplace_par_id" ON "refresh_tokens" ("remplace_par_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "codes_barres" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "bien_id" uuid NOT NULL,
                "valeur" character varying(255) NOT NULL,
                "type" character varying(10) NOT NULL DEFAULT 'CODE128',
                "actif" boolean NOT NULL DEFAULT true,
                "genere_le" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "desactive_le" TIMESTAMP WITH TIME ZONE,
                "motif_desactivation" character varying(255),
                CONSTRAINT "chk_codes_barres_desactivation" CHECK (
                    "actif"
                    OR "desactive_le" IS NOT NULL
                ),
                CONSTRAINT "chk_codes_barres_type" CHECK ("type" IN ('CODE128', 'QR', 'EAN13')),
                CONSTRAINT "pk_codes_barres" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_codes_barres_bien_id" ON "codes_barres" ("bien_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_codes_barres_valeur" ON "codes_barres" ("valeur")
        `);
    await queryRunner.query(`
            CREATE TABLE "services_centres_couts" (
                "service_id" uuid NOT NULL,
                "centre_cout_id" uuid NOT NULL,
                "principal" boolean NOT NULL DEFAULT false,
                CONSTRAINT "pk_services_centres_couts" PRIMARY KEY ("service_id", "centre_cout_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_services_centres_couts_centre_cout_id" ON "services_centres_couts" ("centre_cout_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "amortissements_biens" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "bien_id" uuid NOT NULL,
                "exercice" integer NOT NULL,
                "date_debut_periode" date NOT NULL,
                "date_fin_periode" date NOT NULL,
                "base_amortissable" numeric(18, 2) NOT NULL,
                "dotation" numeric(18, 2) NOT NULL,
                "cumul_amortissements" numeric(18, 2) NOT NULL,
                "valeur_nette_comptable" numeric(18, 2) NOT NULL,
                "mode" character varying(20) NOT NULL,
                "calcule_le" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "calcule_par" uuid,
                "verrouille" boolean NOT NULL DEFAULT false,
                CONSTRAINT "chk_amortissements_biens_montants" CHECK (
                    "base_amortissable" >= 0
                    AND "dotation" >= 0
                    AND "cumul_amortissements" >= 0
                    AND "valeur_nette_comptable" >= 0
                ),
                CONSTRAINT "chk_amortissements_biens_periode" CHECK ("date_fin_periode" >= "date_debut_periode"),
                CONSTRAINT "chk_amortissements_biens_exercice" CHECK (
                    "exercice" BETWEEN 1900 AND 2999
                ),
                CONSTRAINT "chk_amortissements_biens_mode" CHECK ("mode" IN ('LINEAIRE', 'DEGRESSIF')),
                CONSTRAINT "pk_amortissements_biens" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_amortissements_biens_bien_id" ON "amortissements_biens" ("bien_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_amortissements_biens_exercice" ON "amortissements_biens" ("exercice")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_amortissements_biens_calcule_par" ON "amortissements_biens" ("calcule_par")
        `);
    await queryRunner.query(`
            CREATE TABLE "import_jobs" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "type" character varying(20) NOT NULL,
                "nom_fichier" character varying(255) NOT NULL,
                "statut" character varying(20) NOT NULL DEFAULT 'EN_COURS',
                "total_lignes" integer NOT NULL DEFAULT '0',
                "lignes_ok" integer NOT NULL DEFAULT '0',
                "lignes_erreur" integer NOT NULL DEFAULT '0',
                "rapport_erreurs" jsonb NOT NULL DEFAULT '[]',
                "mode" character varying(20) NOT NULL,
                "lance_par" uuid NOT NULL,
                "termine_le" TIMESTAMP WITH TIME ZONE,
                CONSTRAINT "chk_import_jobs_compteurs" CHECK (
                    "total_lignes" >= 0
                    AND "lignes_ok" >= 0
                    AND "lignes_erreur" >= 0
                ),
                CONSTRAINT "chk_import_jobs_mode" CHECK ("mode" IN ('SIMULATION', 'EXECUTION')),
                CONSTRAINT "chk_import_jobs_statut" CHECK (
                    "statut" IN ('EN_COURS', 'TERMINE', 'ECHEC', 'PARTIEL')
                ),
                CONSTRAINT "chk_import_jobs_type" CHECK ("type" IN ('BIENS')),
                CONSTRAINT "pk_import_jobs" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_import_jobs_statut" ON "import_jobs" ("statut")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_import_jobs_lance_par" ON "import_jobs" ("lance_par")
        `);
    await queryRunner.query(`
            CREATE TABLE "campagnes_inventaire" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(30) NOT NULL,
                "libelle" character varying(200) NOT NULL,
                "description" text,
                "date_debut" date NOT NULL,
                "date_fin" date NOT NULL,
                "statut" character varying(20) NOT NULL DEFAULT 'PLANIFIEE',
                "responsable_id" uuid NOT NULL,
                "date_cloture" TIMESTAMP WITH TIME ZONE,
                "cloture_par" uuid,
                "version" integer NOT NULL DEFAULT '1',
                CONSTRAINT "chk_campagnes_inventaire_dates" CHECK ("date_fin" >= "date_debut"),
                CONSTRAINT "chk_campagnes_inventaire_statut" CHECK (
                    "statut" IN ('PLANIFIEE', 'EN_COURS', 'CLOTUREE', 'ANNULEE')
                ),
                CONSTRAINT "pk_campagnes_inventaire" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_inventaire_statut" ON "campagnes_inventaire" ("statut")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_inventaire_responsable_id" ON "campagnes_inventaire" ("responsable_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_inventaire_cloture_par" ON "campagnes_inventaire" ("cloture_par")
        `);
    await queryRunner.query(`
            CREATE TABLE "campagnes_agents" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "campagne_id" uuid NOT NULL,
                "user_id" uuid NOT NULL,
                "zone_id" uuid,
                "role_campagne" character varying(20) NOT NULL DEFAULT 'AGENT',
                CONSTRAINT "chk_campagnes_agents_role_campagne" CHECK ("role_campagne" IN ('AGENT', 'SUPERVISEUR')),
                CONSTRAINT "pk_campagnes_agents" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_agents_user_id" ON "campagnes_agents" ("user_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_agents_zone_id" ON "campagnes_agents" ("zone_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "campagnes_documents" (
                "campagne_id" uuid NOT NULL,
                "document_id" uuid NOT NULL,
                CONSTRAINT "pk_campagnes_documents" PRIMARY KEY ("campagne_id", "document_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_documents_document_id" ON "campagnes_documents" ("document_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "campagnes_perimetres" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "campagne_id" uuid NOT NULL,
                "site_id" uuid NOT NULL,
                "localisation_id" uuid,
                "zone_id" uuid,
                CONSTRAINT "chk_campagnes_perimetres_hierarchie" CHECK (
                    "zone_id" IS NULL
                    OR "localisation_id" IS NOT NULL
                ),
                CONSTRAINT "pk_campagnes_perimetres" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_perimetres_site_id" ON "campagnes_perimetres" ("site_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_perimetres_localisation_id" ON "campagnes_perimetres" ("localisation_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_perimetres_zone_id" ON "campagnes_perimetres" ("zone_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "campagnes_inventaire_lignes" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "campagne_id" uuid NOT NULL,
                "bien_id" uuid,
                "code_scanne" character varying(255),
                "emplacement_theorique_id" uuid,
                "emplacement_constate_id" uuid,
                "etat_constate" character varying(20),
                "statut_ligne" character varying(20) NOT NULL DEFAULT 'A_VERIFIER',
                "scanne_par" uuid,
                "scanne_le" TIMESTAMP WITH TIME ZONE,
                "ecart_valide" boolean NOT NULL DEFAULT false,
                "commentaire" text,
                "photo_document_id" uuid,
                CONSTRAINT "chk_campagnes_inventaire_lignes_surplus" CHECK (
                    "bien_id" IS NOT NULL
                    OR (
                        "statut_ligne" = 'SURPLUS'
                        AND "code_scanne" IS NOT NULL
                    )
                ),
                CONSTRAINT "chk_campagnes_inventaire_lignes_etat_constate" CHECK (
                    "etat_constate" IN (
                        'NEUF',
                        'BON',
                        'USAGE',
                        'DEFECTUEUX',
                        'HORS_SERVICE'
                    )
                ),
                CONSTRAINT "chk_campagnes_inventaire_lignes_statut_ligne" CHECK (
                    "statut_ligne" IN (
                        'A_VERIFIER',
                        'TROUVE',
                        'NON_TROUVE',
                        'DEPLACE',
                        'SURPLUS',
                        'ETAT_DIFFERENT'
                    )
                ),
                CONSTRAINT "pk_campagnes_inventaire_lignes" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_inventaire_lignes_bien_id" ON "campagnes_inventaire_lignes" ("bien_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_inventaire_lignes_emplacement_theorique_id" ON "campagnes_inventaire_lignes" ("emplacement_theorique_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_inventaire_lignes_emplacement_constate_id" ON "campagnes_inventaire_lignes" ("emplacement_constate_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_inventaire_lignes_scanne_par" ON "campagnes_inventaire_lignes" ("scanne_par")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_inventaire_lignes_photo_document_id" ON "campagnes_inventaire_lignes" ("photo_document_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_campagnes_inventaire_lignes_campagne_id_statut_ligne" ON "campagnes_inventaire_lignes" ("campagne_id", "statut_ligne")
        `);
    await queryRunner.query(`
            CREATE TABLE "permissions" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(100) NOT NULL,
                "libelle" character varying(150) NOT NULL,
                "module" character varying(50) NOT NULL,
                CONSTRAINT "chk_permissions_code_format" CHECK ("code" ~ '^[a-z0-9-]+:[a-z0-9-]+$'),
                CONSTRAINT "pk_permissions" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "roles" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "code" character varying(50) NOT NULL,
                "libelle" character varying(150) NOT NULL,
                "description" text,
                "systeme" boolean NOT NULL DEFAULT false,
                CONSTRAINT "pk_roles" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "roles_permissions" (
                "role_id" uuid NOT NULL,
                "permission_id" uuid NOT NULL,
                CONSTRAINT "pk_roles_permissions" PRIMARY KEY ("role_id", "permission_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_roles_permissions_permission_id" ON "roles_permissions" ("permission_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "parametres" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "cle" character varying(100) NOT NULL,
                "valeur" jsonb NOT NULL,
                "type" character varying(10) NOT NULL,
                "description" text,
                "modifiable" boolean NOT NULL DEFAULT true,
                CONSTRAINT "chk_parametres_cle_format" CHECK ("cle" ~ '^[a-z0-9_]+$'),
                CONSTRAINT "chk_parametres_type" CHECK (
                    "type" IN ('STRING', 'NUMBER', 'BOOLEAN', 'JSON')
                ),
                CONSTRAINT "pk_parametres" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "transferts_biens" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "deleted_at" TIMESTAMP WITH TIME ZONE,
                "reference" character varying(30) NOT NULL,
                "type" character varying(20) NOT NULL,
                "statut" character varying(20) NOT NULL DEFAULT 'BROUILLON',
                "service_source_id" uuid,
                "service_destination_id" uuid,
                "emplacement_destination_id" uuid,
                "responsable_destination_id" uuid,
                "motif" text,
                "demandeur_id" uuid NOT NULL,
                "valideur_id" uuid,
                "date_demande" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "date_validation" TIMESTAMP WITH TIME ZONE,
                "date_execution" TIMESTAMP WITH TIME ZONE,
                "commentaire_validation" text,
                "version" integer NOT NULL DEFAULT '1',
                CONSTRAINT "chk_transferts_biens_valideur" CHECK ("valideur_id" <> "demandeur_id"),
                CONSTRAINT "chk_transferts_biens_statut" CHECK (
                    "statut" IN (
                        'BROUILLON',
                        'SOUMIS',
                        'VALIDE',
                        'REJETE',
                        'ANNULE',
                        'EXECUTE'
                    )
                ),
                CONSTRAINT "chk_transferts_biens_type" CHECK ("type" IN ('TRANSFERT', 'AFFECTATION', 'RETOUR')),
                CONSTRAINT "pk_transferts_biens" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_statut" ON "transferts_biens" ("statut")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_service_source_id" ON "transferts_biens" ("service_source_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_service_destination_id" ON "transferts_biens" ("service_destination_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_emplacement_destination_id" ON "transferts_biens" ("emplacement_destination_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_responsable_destination_id" ON "transferts_biens" ("responsable_destination_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_demandeur_id" ON "transferts_biens" ("demandeur_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_valideur_id" ON "transferts_biens" ("valideur_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "transferts_documents" (
                "transfert_id" uuid NOT NULL,
                "document_id" uuid NOT NULL,
                CONSTRAINT "pk_transferts_documents" PRIMARY KEY ("transfert_id", "document_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_documents_document_id" ON "transferts_documents" ("document_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "transferts_biens_lignes" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "transfert_id" uuid NOT NULL,
                "bien_id" uuid NOT NULL,
                "emplacement_source_id" uuid,
                "service_source_id" uuid,
                "responsable_source_id" uuid,
                "etat_au_depart" character varying(20),
                "observation" text,
                CONSTRAINT "chk_transferts_biens_lignes_etat_au_depart" CHECK (
                    "etat_au_depart" IN (
                        'NEUF',
                        'BON',
                        'USAGE',
                        'DEFECTUEUX',
                        'HORS_SERVICE'
                    )
                ),
                CONSTRAINT "pk_transferts_biens_lignes" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_lignes_bien_id" ON "transferts_biens_lignes" ("bien_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_lignes_emplacement_source_id" ON "transferts_biens_lignes" ("emplacement_source_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_lignes_service_source_id" ON "transferts_biens_lignes" ("service_source_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_transferts_biens_lignes_responsable_source_id" ON "transferts_biens_lignes" ("responsable_source_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_transferts_biens_lignes_transfert_id_bien_id" ON "transferts_biens_lignes" ("transfert_id", "bien_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "users_roles" (
                "user_id" uuid NOT NULL,
                "role_id" uuid NOT NULL,
                CONSTRAINT "pk_users_roles" PRIMARY KEY ("user_id", "role_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_users_roles_role_id" ON "users_roles" ("role_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "users_sites" (
                "user_id" uuid NOT NULL,
                "site_id" uuid NOT NULL,
                CONSTRAINT "pk_users_sites" PRIMARY KEY ("user_id", "site_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "idx_users_sites_site_id" ON "users_sites" ("site_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "sequences_codes" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "created_by" uuid,
                "updated_by" uuid,
                "cle" character varying(100) NOT NULL,
                "derniere_valeur" integer NOT NULL DEFAULT '0',
                CONSTRAINT "chk_sequences_codes_derniere_valeur" CHECK ("derniere_valeur" >= 0),
                CONSTRAINT "pk_sequences_codes" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_sequences_codes_cle" ON "sequences_codes" ("cle")
        `);
    await queryRunner.query(`
            ALTER TABLE "categorie_biens"
            ADD CONSTRAINT "fk_categorie_biens_famille_id" FOREIGN KEY ("famille_id") REFERENCES "famille_biens"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "services"
            ADD CONSTRAINT "fk_services_parent_id" FOREIGN KEY ("parent_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "services"
            ADD CONSTRAINT "fk_services_responsable_id" FOREIGN KEY ("responsable_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION DEFERRABLE INITIALLY DEFERRED
        `);
    await queryRunner.query(`
            ALTER TABLE "services"
            ADD CONSTRAINT "fk_services_site_id" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "users"
            ADD CONSTRAINT "fk_users_service_id" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE NO ACTION ON UPDATE NO ACTION DEFERRABLE INITIALLY DEFERRED
        `);
    await queryRunner.query(`
            ALTER TABLE "documents"
            ADD CONSTRAINT "fk_documents_uploaded_by" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "localisations"
            ADD CONSTRAINT "fk_localisations_site_id" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "zones"
            ADD CONSTRAINT "fk_zones_localisation_id" FOREIGN KEY ("localisation_id") REFERENCES "localisations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "emplacements"
            ADD CONSTRAINT "fk_emplacements_zone_id" FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos"
            ADD CONSTRAINT "fk_biens_immos_categorie_id" FOREIGN KEY ("categorie_id") REFERENCES "categorie_biens"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos"
            ADD CONSTRAINT "fk_biens_immos_emplacement_id" FOREIGN KEY ("emplacement_id") REFERENCES "emplacements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos"
            ADD CONSTRAINT "fk_biens_immos_service_id" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos"
            ADD CONSTRAINT "fk_biens_immos_centre_cout_id" FOREIGN KEY ("centre_cout_id") REFERENCES "centres_couts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos"
            ADD CONSTRAINT "fk_biens_immos_responsable_id" FOREIGN KEY ("responsable_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos"
            ADD CONSTRAINT "fk_biens_immos_bien_parent_id" FOREIGN KEY ("bien_parent_id") REFERENCES "biens_immos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos"
            ADD CONSTRAINT "fk_biens_immos_fournisseur_id" FOREIGN KEY ("fournisseur_id") REFERENCES "fournisseurs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_documents"
            ADD CONSTRAINT "fk_biens_documents_bien_id" FOREIGN KEY ("bien_id") REFERENCES "biens_immos"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_documents"
            ADD CONSTRAINT "fk_biens_documents_document_id" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "journal_audit_biens"
            ADD CONSTRAINT "fk_journal_audit_biens_bien_id" FOREIGN KEY ("bien_id") REFERENCES "biens_immos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "journal_audit_biens"
            ADD CONSTRAINT "fk_journal_audit_biens_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "jetons_reinitialisation"
            ADD CONSTRAINT "fk_jetons_reinitialisation_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "refresh_tokens"
            ADD CONSTRAINT "fk_refresh_tokens_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "refresh_tokens"
            ADD CONSTRAINT "fk_refresh_tokens_remplace_par_id" FOREIGN KEY ("remplace_par_id") REFERENCES "refresh_tokens"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "codes_barres"
            ADD CONSTRAINT "fk_codes_barres_bien_id" FOREIGN KEY ("bien_id") REFERENCES "biens_immos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "services_centres_couts"
            ADD CONSTRAINT "fk_services_centres_couts_service_id" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "services_centres_couts"
            ADD CONSTRAINT "fk_services_centres_couts_centre_cout_id" FOREIGN KEY ("centre_cout_id") REFERENCES "centres_couts"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "amortissements_biens"
            ADD CONSTRAINT "fk_amortissements_biens_bien_id" FOREIGN KEY ("bien_id") REFERENCES "biens_immos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "amortissements_biens"
            ADD CONSTRAINT "fk_amortissements_biens_calcule_par" FOREIGN KEY ("calcule_par") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "import_jobs"
            ADD CONSTRAINT "fk_import_jobs_lance_par" FOREIGN KEY ("lance_par") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire"
            ADD CONSTRAINT "fk_campagnes_inventaire_responsable_id" FOREIGN KEY ("responsable_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire"
            ADD CONSTRAINT "fk_campagnes_inventaire_cloture_par" FOREIGN KEY ("cloture_par") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_agents"
            ADD CONSTRAINT "fk_campagnes_agents_campagne_id" FOREIGN KEY ("campagne_id") REFERENCES "campagnes_inventaire"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_agents"
            ADD CONSTRAINT "fk_campagnes_agents_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_agents"
            ADD CONSTRAINT "fk_campagnes_agents_zone_id" FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_documents"
            ADD CONSTRAINT "fk_campagnes_documents_campagne_id" FOREIGN KEY ("campagne_id") REFERENCES "campagnes_inventaire"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_documents"
            ADD CONSTRAINT "fk_campagnes_documents_document_id" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_perimetres"
            ADD CONSTRAINT "fk_campagnes_perimetres_campagne_id" FOREIGN KEY ("campagne_id") REFERENCES "campagnes_inventaire"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_perimetres"
            ADD CONSTRAINT "fk_campagnes_perimetres_site_id" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_perimetres"
            ADD CONSTRAINT "fk_campagnes_perimetres_localisation_id" FOREIGN KEY ("localisation_id") REFERENCES "localisations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_perimetres"
            ADD CONSTRAINT "fk_campagnes_perimetres_zone_id" FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes"
            ADD CONSTRAINT "fk_campagnes_inventaire_lignes_campagne_id" FOREIGN KEY ("campagne_id") REFERENCES "campagnes_inventaire"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes"
            ADD CONSTRAINT "fk_campagnes_inventaire_lignes_bien_id" FOREIGN KEY ("bien_id") REFERENCES "biens_immos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes"
            ADD CONSTRAINT "fk_campagnes_inventaire_lignes_emplacement_theorique_id" FOREIGN KEY ("emplacement_theorique_id") REFERENCES "emplacements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes"
            ADD CONSTRAINT "fk_campagnes_inventaire_lignes_emplacement_constate_id" FOREIGN KEY ("emplacement_constate_id") REFERENCES "emplacements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes"
            ADD CONSTRAINT "fk_campagnes_inventaire_lignes_scanne_par" FOREIGN KEY ("scanne_par") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes"
            ADD CONSTRAINT "fk_campagnes_inventaire_lignes_photo_document_id" FOREIGN KEY ("photo_document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "roles_permissions"
            ADD CONSTRAINT "fk_roles_permissions_role_id" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "roles_permissions"
            ADD CONSTRAINT "fk_roles_permissions_permission_id" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens"
            ADD CONSTRAINT "fk_transferts_biens_service_source_id" FOREIGN KEY ("service_source_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens"
            ADD CONSTRAINT "fk_transferts_biens_service_destination_id" FOREIGN KEY ("service_destination_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens"
            ADD CONSTRAINT "fk_transferts_biens_emplacement_destination_id" FOREIGN KEY ("emplacement_destination_id") REFERENCES "emplacements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens"
            ADD CONSTRAINT "fk_transferts_biens_responsable_destination_id" FOREIGN KEY ("responsable_destination_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens"
            ADD CONSTRAINT "fk_transferts_biens_demandeur_id" FOREIGN KEY ("demandeur_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens"
            ADD CONSTRAINT "fk_transferts_biens_valideur_id" FOREIGN KEY ("valideur_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_documents"
            ADD CONSTRAINT "fk_transferts_documents_transfert_id" FOREIGN KEY ("transfert_id") REFERENCES "transferts_biens"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_documents"
            ADD CONSTRAINT "fk_transferts_documents_document_id" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens_lignes"
            ADD CONSTRAINT "fk_transferts_biens_lignes_transfert_id" FOREIGN KEY ("transfert_id") REFERENCES "transferts_biens"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens_lignes"
            ADD CONSTRAINT "fk_transferts_biens_lignes_bien_id" FOREIGN KEY ("bien_id") REFERENCES "biens_immos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens_lignes"
            ADD CONSTRAINT "fk_transferts_biens_lignes_emplacement_source_id" FOREIGN KEY ("emplacement_source_id") REFERENCES "emplacements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens_lignes"
            ADD CONSTRAINT "fk_transferts_biens_lignes_service_source_id" FOREIGN KEY ("service_source_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens_lignes"
            ADD CONSTRAINT "fk_transferts_biens_lignes_responsable_source_id" FOREIGN KEY ("responsable_source_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "users_roles"
            ADD CONSTRAINT "fk_users_roles_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "users_roles"
            ADD CONSTRAINT "fk_users_roles_role_id" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "users_sites"
            ADD CONSTRAINT "fk_users_sites_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "users_sites"
            ADD CONSTRAINT "fk_users_sites_site_id" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);

    for (const index of MANUAL_INDEXES) {
      await queryRunner.query(index.sql);
    }

    // Append-only audit journal (section 4.9): rejected even for the application role.
    await queryRunner.query(`
            CREATE FUNCTION "journal_audit_biens_append_only"() RETURNS trigger
            LANGUAGE plpgsql AS $$
            BEGIN
                RAISE EXCEPTION USING
                    ERRCODE = 'AP001',
                    MESSAGE = 'Le journal d''audit des biens est en ajout seul : modification et suppression interdites.';
            END;
            $$
        `);
    await queryRunner.query(`
            CREATE TRIGGER "trg_journal_audit_biens_append_only"
            BEFORE UPDATE OR DELETE ON "journal_audit_biens"
            FOR EACH ROW EXECUTE FUNCTION "journal_audit_biens_append_only"()
        `);
    await queryRunner.query(`
            CREATE TRIGGER "trg_journal_audit_biens_no_truncate"
            BEFORE TRUNCATE ON "journal_audit_biens"
            FOR EACH STATEMENT EXECUTE FUNCTION "journal_audit_biens_append_only"()
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_journal_audit_biens_no_truncate" ON "journal_audit_biens"`,
    );
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_journal_audit_biens_append_only" ON "journal_audit_biens"`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS "journal_audit_biens_append_only"()`,
    );
    for (const index of [...MANUAL_INDEXES].reverse()) {
      await queryRunner.query(`DROP INDEX IF EXISTS "public"."${index.name}"`);
    }
    await queryRunner.query(`
            ALTER TABLE "users_sites" DROP CONSTRAINT "fk_users_sites_site_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "users_sites" DROP CONSTRAINT "fk_users_sites_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "users_roles" DROP CONSTRAINT "fk_users_roles_role_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "users_roles" DROP CONSTRAINT "fk_users_roles_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens_lignes" DROP CONSTRAINT "fk_transferts_biens_lignes_responsable_source_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens_lignes" DROP CONSTRAINT "fk_transferts_biens_lignes_service_source_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens_lignes" DROP CONSTRAINT "fk_transferts_biens_lignes_emplacement_source_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens_lignes" DROP CONSTRAINT "fk_transferts_biens_lignes_bien_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens_lignes" DROP CONSTRAINT "fk_transferts_biens_lignes_transfert_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_documents" DROP CONSTRAINT "fk_transferts_documents_document_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_documents" DROP CONSTRAINT "fk_transferts_documents_transfert_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens" DROP CONSTRAINT "fk_transferts_biens_valideur_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens" DROP CONSTRAINT "fk_transferts_biens_demandeur_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens" DROP CONSTRAINT "fk_transferts_biens_responsable_destination_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens" DROP CONSTRAINT "fk_transferts_biens_emplacement_destination_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens" DROP CONSTRAINT "fk_transferts_biens_service_destination_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "transferts_biens" DROP CONSTRAINT "fk_transferts_biens_service_source_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "roles_permissions" DROP CONSTRAINT "fk_roles_permissions_permission_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "roles_permissions" DROP CONSTRAINT "fk_roles_permissions_role_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes" DROP CONSTRAINT "fk_campagnes_inventaire_lignes_photo_document_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes" DROP CONSTRAINT "fk_campagnes_inventaire_lignes_scanne_par"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes" DROP CONSTRAINT "fk_campagnes_inventaire_lignes_emplacement_constate_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes" DROP CONSTRAINT "fk_campagnes_inventaire_lignes_emplacement_theorique_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes" DROP CONSTRAINT "fk_campagnes_inventaire_lignes_bien_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire_lignes" DROP CONSTRAINT "fk_campagnes_inventaire_lignes_campagne_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_perimetres" DROP CONSTRAINT "fk_campagnes_perimetres_zone_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_perimetres" DROP CONSTRAINT "fk_campagnes_perimetres_localisation_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_perimetres" DROP CONSTRAINT "fk_campagnes_perimetres_site_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_perimetres" DROP CONSTRAINT "fk_campagnes_perimetres_campagne_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_documents" DROP CONSTRAINT "fk_campagnes_documents_document_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_documents" DROP CONSTRAINT "fk_campagnes_documents_campagne_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_agents" DROP CONSTRAINT "fk_campagnes_agents_zone_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_agents" DROP CONSTRAINT "fk_campagnes_agents_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_agents" DROP CONSTRAINT "fk_campagnes_agents_campagne_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire" DROP CONSTRAINT "fk_campagnes_inventaire_cloture_par"
        `);
    await queryRunner.query(`
            ALTER TABLE "campagnes_inventaire" DROP CONSTRAINT "fk_campagnes_inventaire_responsable_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "import_jobs" DROP CONSTRAINT "fk_import_jobs_lance_par"
        `);
    await queryRunner.query(`
            ALTER TABLE "amortissements_biens" DROP CONSTRAINT "fk_amortissements_biens_calcule_par"
        `);
    await queryRunner.query(`
            ALTER TABLE "amortissements_biens" DROP CONSTRAINT "fk_amortissements_biens_bien_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "services_centres_couts" DROP CONSTRAINT "fk_services_centres_couts_centre_cout_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "services_centres_couts" DROP CONSTRAINT "fk_services_centres_couts_service_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "codes_barres" DROP CONSTRAINT "fk_codes_barres_bien_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "refresh_tokens" DROP CONSTRAINT "fk_refresh_tokens_remplace_par_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "refresh_tokens" DROP CONSTRAINT "fk_refresh_tokens_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "jetons_reinitialisation" DROP CONSTRAINT "fk_jetons_reinitialisation_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "journal_audit_biens" DROP CONSTRAINT "fk_journal_audit_biens_user_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "journal_audit_biens" DROP CONSTRAINT "fk_journal_audit_biens_bien_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_documents" DROP CONSTRAINT "fk_biens_documents_document_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_documents" DROP CONSTRAINT "fk_biens_documents_bien_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos" DROP CONSTRAINT "fk_biens_immos_fournisseur_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos" DROP CONSTRAINT "fk_biens_immos_bien_parent_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos" DROP CONSTRAINT "fk_biens_immos_responsable_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos" DROP CONSTRAINT "fk_biens_immos_centre_cout_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos" DROP CONSTRAINT "fk_biens_immos_service_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos" DROP CONSTRAINT "fk_biens_immos_emplacement_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "biens_immos" DROP CONSTRAINT "fk_biens_immos_categorie_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "emplacements" DROP CONSTRAINT "fk_emplacements_zone_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "zones" DROP CONSTRAINT "fk_zones_localisation_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "localisations" DROP CONSTRAINT "fk_localisations_site_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "documents" DROP CONSTRAINT "fk_documents_uploaded_by"
        `);
    await queryRunner.query(`
            ALTER TABLE "users" DROP CONSTRAINT "fk_users_service_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "services" DROP CONSTRAINT "fk_services_site_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "services" DROP CONSTRAINT "fk_services_responsable_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "services" DROP CONSTRAINT "fk_services_parent_id"
        `);
    await queryRunner.query(`
            ALTER TABLE "categorie_biens" DROP CONSTRAINT "fk_categorie_biens_famille_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_sequences_codes_cle"
        `);
    await queryRunner.query(`
            DROP TABLE "sequences_codes"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_users_sites_site_id"
        `);
    await queryRunner.query(`
            DROP TABLE "users_sites"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_users_roles_role_id"
        `);
    await queryRunner.query(`
            DROP TABLE "users_roles"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_transferts_biens_lignes_transfert_id_bien_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_lignes_responsable_source_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_lignes_service_source_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_lignes_emplacement_source_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_lignes_bien_id"
        `);
    await queryRunner.query(`
            DROP TABLE "transferts_biens_lignes"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_documents_document_id"
        `);
    await queryRunner.query(`
            DROP TABLE "transferts_documents"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_valideur_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_demandeur_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_responsable_destination_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_emplacement_destination_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_service_destination_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_service_source_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_transferts_biens_statut"
        `);
    await queryRunner.query(`
            DROP TABLE "transferts_biens"
        `);
    await queryRunner.query(`
            DROP TABLE "parametres"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_roles_permissions_permission_id"
        `);
    await queryRunner.query(`
            DROP TABLE "roles_permissions"
        `);
    await queryRunner.query(`
            DROP TABLE "roles"
        `);
    await queryRunner.query(`
            DROP TABLE "permissions"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_inventaire_lignes_campagne_id_statut_ligne"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_inventaire_lignes_photo_document_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_inventaire_lignes_scanne_par"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_inventaire_lignes_emplacement_constate_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_inventaire_lignes_emplacement_theorique_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_inventaire_lignes_bien_id"
        `);
    await queryRunner.query(`
            DROP TABLE "campagnes_inventaire_lignes"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_perimetres_zone_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_perimetres_localisation_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_perimetres_site_id"
        `);
    await queryRunner.query(`
            DROP TABLE "campagnes_perimetres"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_documents_document_id"
        `);
    await queryRunner.query(`
            DROP TABLE "campagnes_documents"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_agents_zone_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_agents_user_id"
        `);
    await queryRunner.query(`
            DROP TABLE "campagnes_agents"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_inventaire_cloture_par"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_inventaire_responsable_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_campagnes_inventaire_statut"
        `);
    await queryRunner.query(`
            DROP TABLE "campagnes_inventaire"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_import_jobs_lance_par"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_import_jobs_statut"
        `);
    await queryRunner.query(`
            DROP TABLE "import_jobs"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_amortissements_biens_calcule_par"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_amortissements_biens_exercice"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_amortissements_biens_bien_id"
        `);
    await queryRunner.query(`
            DROP TABLE "amortissements_biens"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_services_centres_couts_centre_cout_id"
        `);
    await queryRunner.query(`
            DROP TABLE "services_centres_couts"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_codes_barres_valeur"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_codes_barres_bien_id"
        `);
    await queryRunner.query(`
            DROP TABLE "codes_barres"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_refresh_tokens_remplace_par_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_refresh_tokens_token_hash"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_refresh_tokens_user_id"
        `);
    await queryRunner.query(`
            DROP TABLE "refresh_tokens"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_jetons_reinitialisation_jeton_hash"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_jetons_reinitialisation_user_id"
        `);
    await queryRunner.query(`
            DROP TABLE "jetons_reinitialisation"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_journal_audit_biens_created_at"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_journal_audit_biens_reference_externe"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_journal_audit_biens_action"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_journal_audit_biens_user_id"
        `);
    await queryRunner.query(`
            DROP TABLE "journal_audit_biens"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_biens_documents_document_id"
        `);
    await queryRunner.query(`
            DROP TABLE "biens_documents"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_biens_immos_fournisseur_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_biens_immos_numero_serie"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_biens_immos_statut"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_biens_immos_bien_parent_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_biens_immos_responsable_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_biens_immos_centre_cout_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_biens_immos_service_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_biens_immos_emplacement_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_biens_immos_categorie_id"
        `);
    await queryRunner.query(`
            DROP TABLE "biens_immos"
        `);
    await queryRunner.query(`
            DROP TABLE "fournisseurs"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_emplacements_zone_id"
        `);
    await queryRunner.query(`
            DROP TABLE "emplacements"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_zones_localisation_id"
        `);
    await queryRunner.query(`
            DROP TABLE "zones"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_localisations_site_id"
        `);
    await queryRunner.query(`
            DROP TABLE "localisations"
        `);
    await queryRunner.query(`
            DROP TABLE "centres_couts"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_documents_uploaded_by"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_documents_hash_sha256"
        `);
    await queryRunner.query(`
            DROP TABLE "documents"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_users_service_id"
        `);
    await queryRunner.query(`
            DROP TABLE "users"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_services_site_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_services_responsable_id"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_services_parent_id"
        `);
    await queryRunner.query(`
            DROP TABLE "services"
        `);
    await queryRunner.query(`
            DROP TABLE "sites"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."idx_categorie_biens_famille_id"
        `);
    await queryRunner.query(`
            DROP TABLE "categorie_biens"
        `);
    await queryRunner.query(`
            DROP TABLE "famille_biens"
        `);
    await queryRunner.query(`DROP EXTENSION IF EXISTS "pg_trgm"`);
  }
}
