import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Inventory no longer needs a campaign, and a zone belongs directly to a site.
 * Drops the campaign tables and `localisations`, re-parents `zones`, and adds
 * the append-only `inventaires` table.
 */
export class SimplifyInventoryAndPlaces1795605000000 implements MigrationInterface {
  name = 'SimplifyInventoryAndPlaces1795605000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM sequences_codes WHERE cle LIKE 'INV-%'`);
    await queryRunner.query(`DROP TABLE IF EXISTS "campagnes_documents"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "campagnes_inventaire_lignes"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "campagnes_agents"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "campagnes_perimetres"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "campagnes_inventaire"`);

    await queryRunner.query(`
      WITH ranked AS (
        SELECT z.id,
               row_number() OVER (
                 PARTITION BY l.site_id, lower(z.code)
                 ORDER BY z.created_at, z.id
               ) AS n,
               l.code AS loc_code
        FROM zones z
        INNER JOIN localisations l ON l.id = z.localisation_id
      )
      UPDATE zones z
      SET code = left(z.code, 20) || '-' || left(r.loc_code, 8)
      FROM ranked r
      WHERE z.id = r.id AND r.n > 1
    `);
    await queryRunner.query(`ALTER TABLE "zones" ADD COLUMN "site_id" uuid`);
    await queryRunner.query(`
      UPDATE "zones" z
      SET site_id = l.site_id
      FROM localisations l
      WHERE l.id = z.localisation_id
    `);
    await queryRunner.query(`ALTER TABLE "zones" ALTER COLUMN "site_id" SET NOT NULL`);
    await queryRunner.query(
      `ALTER TABLE "zones" DROP CONSTRAINT "fk_zones_localisation_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_zones_localisation_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_zones_localisation_id_code"`,
    );
    await queryRunner.query(`ALTER TABLE "zones" DROP COLUMN "localisation_id"`);
    await queryRunner.query(
      `CREATE INDEX "idx_zones_site_id" ON "zones" ("site_id")`,
    );
    await queryRunner.query(`
      ALTER TABLE "zones"
      ADD CONSTRAINT "fk_zones_site_id"
      FOREIGN KEY ("site_id") REFERENCES "sites"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_zones_site_id_code"
      ON "zones" ("site_id", lower("code"))
      WHERE "deleted_at" IS NULL
    `);
    await queryRunner.query(`DROP TABLE "localisations"`);

    await queryRunner.query(`
      CREATE TABLE "inventaires" (
        "id" uuid NOT NULL DEFAULT uuidv7(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "created_by" uuid,
        "updated_by" uuid,
        "bien_id" uuid NOT NULL,
        "utilisateur_id" uuid NOT NULL,
        "etat_constate" character varying(20) NOT NULL,
        "emplacement_constate_id" uuid NOT NULL,
        "commentaire" text,
        "photo_document_id" uuid,
        "constate_le" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "chk_inventaires_etat_constate" CHECK (
          "etat_constate" IN ('NEUF', 'BON', 'USAGE', 'DEFECTUEUX', 'HORS_SERVICE')
        ),
        CONSTRAINT "pk_inventaires" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_inventaires_bien_id" ON "inventaires" ("bien_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_inventaires_utilisateur_id" ON "inventaires" ("utilisateur_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_inventaires_emplacement_constate_id" ON "inventaires" ("emplacement_constate_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_inventaires_photo_document_id" ON "inventaires" ("photo_document_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_inventaires_constate_le" ON "inventaires" ("constate_le")`,
    );
    await queryRunner.query(`
      ALTER TABLE "inventaires"
      ADD CONSTRAINT "fk_inventaires_bien_id"
        FOREIGN KEY ("bien_id") REFERENCES "biens_immos"("id") ON DELETE RESTRICT,
      ADD CONSTRAINT "fk_inventaires_utilisateur_id"
        FOREIGN KEY ("utilisateur_id") REFERENCES "users"("id") ON DELETE RESTRICT,
      ADD CONSTRAINT "fk_inventaires_emplacement_constate_id"
        FOREIGN KEY ("emplacement_constate_id") REFERENCES "emplacements"("id") ON DELETE RESTRICT,
      ADD CONSTRAINT "fk_inventaires_photo_document_id"
        FOREIGN KEY ("photo_document_id") REFERENCES "documents"("id") ON DELETE RESTRICT
    `);

    await queryRunner.query(`
      DELETE FROM permissions
      WHERE split_part(code, ':', 1) IN ('campagnes-inventaire', 'localisations')
    `);
    await queryRunner.query(`
      INSERT INTO permissions (code, libelle, module)
      SELECT v.code, v.libelle, 'inventaires'
      FROM (VALUES
        ('inventaires:read', 'Inventaires : consulter'),
        ('inventaires:create', 'Inventaires : créer')
      ) AS v(code, libelle)
      WHERE NOT EXISTS (
        SELECT 1 FROM permissions p
        WHERE lower(p.code) = lower(v.code) AND p.deleted_at IS NULL
      )
    `);
    await queryRunner.query(`
      INSERT INTO roles_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM roles r
      INNER JOIN permissions p ON p.deleted_at IS NULL
      WHERE r.deleted_at IS NULL
        AND r.systeme = true
        AND (
          (upper(r.code) IN ('ADMIN', 'GESTIONNAIRE_PATRIMOINE', 'AGENT_INVENTAIRE')
            AND p.code IN ('inventaires:read', 'inventaires:create'))
          OR (upper(r.code) IN ('RESPONSABLE_SERVICE', 'AUDITEUR')
            AND p.code = 'inventaires:read')
        )
      ON CONFLICT ON CONSTRAINT pk_roles_permissions DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM permissions
      WHERE split_part(code, ':', 1) = 'inventaires'
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "inventaires"`);

    await queryRunner.query(`
      CREATE TABLE "localisations" (
        "id" uuid NOT NULL DEFAULT uuidv7(),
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
    await queryRunner.query(
      `CREATE INDEX "idx_localisations_site_id" ON "localisations" ("site_id")`,
    );
    await queryRunner.query(`
      ALTER TABLE "localisations"
      ADD CONSTRAINT "fk_localisations_site_id"
      FOREIGN KEY ("site_id") REFERENCES "sites"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_localisations_site_id_code"
      ON "localisations" ("site_id", lower("code"))
      WHERE "deleted_at" IS NULL
    `);
    await queryRunner.query(`
      INSERT INTO localisations (code, nom, type, site_id)
      SELECT 'RETABLI', 'Rétabli', 'AUTRE', z.site_id
      FROM zones z
      GROUP BY z.site_id
    `);
    await queryRunner.query(`ALTER TABLE "zones" ADD COLUMN "localisation_id" uuid`);
    await queryRunner.query(`
      UPDATE zones z
      SET localisation_id = l.id
      FROM localisations l
      WHERE l.site_id = z.site_id AND l.code = 'RETABLI'
    `);
    await queryRunner.query(
      `ALTER TABLE "zones" ALTER COLUMN "localisation_id" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "zones" DROP CONSTRAINT "fk_zones_site_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_zones_site_id"`);
    await queryRunner.query(`DROP INDEX "public"."uq_zones_site_id_code"`);
    await queryRunner.query(`ALTER TABLE "zones" DROP COLUMN "site_id"`);
    await queryRunner.query(
      `CREATE INDEX "idx_zones_localisation_id" ON "zones" ("localisation_id")`,
    );
    await queryRunner.query(`
      ALTER TABLE "zones"
      ADD CONSTRAINT "fk_zones_localisation_id"
      FOREIGN KEY ("localisation_id") REFERENCES "localisations"("id")
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_zones_localisation_id_code"
      ON "zones" ("localisation_id", lower("code"))
      WHERE "deleted_at" IS NULL
    `);

    await this.restoreCampaigns(queryRunner);
  }

  /** Recreates the campaign schema, including the gap-tracking columns. */
  private async restoreCampaigns(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "campagnes_inventaire" (
        "id" uuid NOT NULL DEFAULT uuidv7(),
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
    await queryRunner.query(
      `CREATE INDEX "idx_campagnes_inventaire_statut" ON "campagnes_inventaire" ("statut")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campagnes_inventaire_responsable_id" ON "campagnes_inventaire" ("responsable_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campagnes_inventaire_cloture_par" ON "campagnes_inventaire" ("cloture_par")`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_campagnes_inventaire_code"
      ON "campagnes_inventaire" (lower("code")) WHERE "deleted_at" IS NULL
    `);
    await queryRunner.query(`
      CREATE TABLE "campagnes_agents" (
        "id" uuid NOT NULL DEFAULT uuidv7(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "created_by" uuid,
        "updated_by" uuid,
        "campagne_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "zone_id" uuid,
        "role_campagne" character varying(20) NOT NULL DEFAULT 'AGENT',
        CONSTRAINT "chk_campagnes_agents_role_campagne" CHECK (
          "role_campagne" IN ('AGENT', 'SUPERVISEUR')
        ),
        CONSTRAINT "pk_campagnes_agents" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_campagnes_agents_user_id" ON "campagnes_agents" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campagnes_agents_zone_id" ON "campagnes_agents" ("zone_id")`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_campagnes_agents_campagne_id_user_id_zone_id"
      ON "campagnes_agents" ("campagne_id", "user_id", "zone_id") NULLS NOT DISTINCT
    `);
    await queryRunner.query(`
      CREATE TABLE "campagnes_documents" (
        "campagne_id" uuid NOT NULL,
        "document_id" uuid NOT NULL,
        CONSTRAINT "pk_campagnes_documents" PRIMARY KEY ("campagne_id", "document_id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_campagnes_documents_document_id" ON "campagnes_documents" ("document_id")`,
    );
    await queryRunner.query(`
      CREATE TABLE "campagnes_perimetres" (
        "id" uuid NOT NULL DEFAULT uuidv7(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "created_by" uuid,
        "updated_by" uuid,
        "campagne_id" uuid NOT NULL,
        "site_id" uuid NOT NULL,
        "localisation_id" uuid,
        "zone_id" uuid,
        CONSTRAINT "chk_campagnes_perimetres_hierarchie" CHECK (
          "zone_id" IS NULL OR "localisation_id" IS NOT NULL
        ),
        CONSTRAINT "pk_campagnes_perimetres" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_campagnes_perimetres_site_id" ON "campagnes_perimetres" ("site_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campagnes_perimetres_localisation_id" ON "campagnes_perimetres" ("localisation_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_campagnes_perimetres_zone_id" ON "campagnes_perimetres" ("zone_id")`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_campagnes_perimetres_perimetre"
      ON "campagnes_perimetres" ("campagne_id", "site_id", "localisation_id", "zone_id")
      NULLS NOT DISTINCT
    `);
    await queryRunner.query(`
      CREATE TABLE "campagnes_inventaire_lignes" (
        "id" uuid NOT NULL DEFAULT uuidv7(),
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
        "ecart_valide_par" uuid,
        "ecart_valide_le" TIMESTAMP WITH TIME ZONE,
        "ecart_applique_par" uuid,
        "ecart_applique_le" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "chk_campagnes_inventaire_lignes_surplus" CHECK (
          "bien_id" IS NOT NULL
          OR ("statut_ligne" = 'SURPLUS' AND "code_scanne" IS NOT NULL)
        ),
        CONSTRAINT "chk_campagnes_inventaire_lignes_etat_constate" CHECK (
          "etat_constate" IN ('NEUF', 'BON', 'USAGE', 'DEFECTUEUX', 'HORS_SERVICE')
        ),
        CONSTRAINT "chk_campagnes_inventaire_lignes_statut_ligne" CHECK (
          "statut_ligne" IN (
            'A_VERIFIER', 'TROUVE', 'NON_TROUVE', 'DEPLACE', 'SURPLUS', 'ETAT_DIFFERENT'
          )
        ),
        CONSTRAINT "pk_campagnes_inventaire_lignes" PRIMARY KEY ("id")
      )
    `);
    for (const column of [
      'bien_id',
      'emplacement_theorique_id',
      'emplacement_constate_id',
      'scanne_par',
      'photo_document_id',
      'ecart_valide_par',
      'ecart_applique_par',
    ]) {
      await queryRunner.query(
        `CREATE INDEX "idx_campagnes_inventaire_lignes_${column}" ON "campagnes_inventaire_lignes" ("${column}")`,
      );
    }
    await queryRunner.query(`
      CREATE INDEX "idx_campagnes_inventaire_lignes_campagne_id_statut_ligne"
      ON "campagnes_inventaire_lignes" ("campagne_id", "statut_ligne")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_campagnes_inventaire_lignes_campagne_id_bien_id"
      ON "campagnes_inventaire_lignes" ("campagne_id", "bien_id")
      WHERE "bien_id" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_campagnes_inventaire_lignes_campagne_id_code_scanne"
      ON "campagnes_inventaire_lignes" ("campagne_id", "code_scanne")
      WHERE "bien_id" IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "campagnes_inventaire"
        ADD CONSTRAINT "fk_campagnes_inventaire_responsable_id"
          FOREIGN KEY ("responsable_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_inventaire_cloture_par"
          FOREIGN KEY ("cloture_par") REFERENCES "users"("id") ON DELETE RESTRICT
    `);
    await queryRunner.query(`
      ALTER TABLE "campagnes_agents"
        ADD CONSTRAINT "fk_campagnes_agents_campagne_id"
          FOREIGN KEY ("campagne_id") REFERENCES "campagnes_inventaire"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_agents_user_id"
          FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_agents_zone_id"
          FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE RESTRICT
    `);
    await queryRunner.query(`
      ALTER TABLE "campagnes_documents"
        ADD CONSTRAINT "fk_campagnes_documents_campagne_id"
          FOREIGN KEY ("campagne_id") REFERENCES "campagnes_inventaire"("id") ON DELETE CASCADE,
        ADD CONSTRAINT "fk_campagnes_documents_document_id"
          FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "campagnes_perimetres"
        ADD CONSTRAINT "fk_campagnes_perimetres_campagne_id"
          FOREIGN KEY ("campagne_id") REFERENCES "campagnes_inventaire"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_perimetres_site_id"
          FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_perimetres_localisation_id"
          FOREIGN KEY ("localisation_id") REFERENCES "localisations"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_perimetres_zone_id"
          FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE RESTRICT
    `);
    await queryRunner.query(`
      ALTER TABLE "campagnes_inventaire_lignes"
        ADD CONSTRAINT "fk_campagnes_inventaire_lignes_campagne_id"
          FOREIGN KEY ("campagne_id") REFERENCES "campagnes_inventaire"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_inventaire_lignes_bien_id"
          FOREIGN KEY ("bien_id") REFERENCES "biens_immos"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_inventaire_lignes_emplacement_theorique_id"
          FOREIGN KEY ("emplacement_theorique_id") REFERENCES "emplacements"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_inventaire_lignes_emplacement_constate_id"
          FOREIGN KEY ("emplacement_constate_id") REFERENCES "emplacements"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_inventaire_lignes_scanne_par"
          FOREIGN KEY ("scanne_par") REFERENCES "users"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_inventaire_lignes_photo_document_id"
          FOREIGN KEY ("photo_document_id") REFERENCES "documents"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_inventaire_lignes_ecart_valide_par"
          FOREIGN KEY ("ecart_valide_par") REFERENCES "users"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "fk_campagnes_inventaire_lignes_ecart_applique_par"
          FOREIGN KEY ("ecart_applique_par") REFERENCES "users"("id") ON DELETE RESTRICT
    `);
  }
}
