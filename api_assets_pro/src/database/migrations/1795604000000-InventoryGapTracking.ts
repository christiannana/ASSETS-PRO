import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Who validated and who applied an inventory gap, and when. `ecart_applique_le`
 * freezes the line: an applied gap is never applied twice.
 */
export class InventoryGapTracking1795604000000 implements MigrationInterface {
  name = 'InventoryGapTracking1795604000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "campagnes_inventaire_lignes"
        ADD COLUMN "ecart_valide_par" uuid,
        ADD COLUMN "ecart_valide_le" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN "ecart_applique_par" uuid,
        ADD COLUMN "ecart_applique_le" TIMESTAMP WITH TIME ZONE
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_campagnes_inventaire_lignes_ecart_valide_par"
        ON "campagnes_inventaire_lignes" ("ecart_valide_par")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_campagnes_inventaire_lignes_ecart_applique_par"
        ON "campagnes_inventaire_lignes" ("ecart_applique_par")
    `);
    await queryRunner.query(`
      ALTER TABLE "campagnes_inventaire_lignes"
        ADD CONSTRAINT "fk_campagnes_inventaire_lignes_ecart_valide_par"
          FOREIGN KEY ("ecart_valide_par") REFERENCES "users"("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION,
        ADD CONSTRAINT "fk_campagnes_inventaire_lignes_ecart_applique_par"
          FOREIGN KEY ("ecart_applique_par") REFERENCES "users"("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "campagnes_inventaire_lignes"
        DROP CONSTRAINT "fk_campagnes_inventaire_lignes_ecart_applique_par",
        DROP CONSTRAINT "fk_campagnes_inventaire_lignes_ecart_valide_par"
    `);
    await queryRunner.query(
      `DROP INDEX "idx_campagnes_inventaire_lignes_ecart_applique_par"`,
    );
    await queryRunner.query(
      `DROP INDEX "idx_campagnes_inventaire_lignes_ecart_valide_par"`,
    );
    await queryRunner.query(`
      ALTER TABLE "campagnes_inventaire_lignes"
        DROP COLUMN "ecart_applique_le",
        DROP COLUMN "ecart_applique_par",
        DROP COLUMN "ecart_valide_le",
        DROP COLUMN "ecart_valide_par"
    `);
  }
}
