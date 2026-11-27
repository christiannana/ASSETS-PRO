import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Category code prefixes are unique among non-deleted rows and at least two
 * characters long (they are embedded in generated asset codes).
 */
export class UniqueCategoryCodePrefix1795601000000 implements MigrationInterface {
  name = 'UniqueCategoryCodePrefix1795601000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "categorie_biens" DROP CONSTRAINT "chk_categorie_biens_prefixe_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "categorie_biens" ADD CONSTRAINT "chk_categorie_biens_prefixe_code" CHECK ("prefixe_code" ~ '^[A-Z0-9]{2,10}$')`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_categorie_biens_prefixe_code" ON "categorie_biens" (lower("prefixe_code")) WHERE "deleted_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "uq_categorie_biens_prefixe_code"`);
    await queryRunner.query(
      `ALTER TABLE "categorie_biens" DROP CONSTRAINT "chk_categorie_biens_prefixe_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "categorie_biens" ADD CONSTRAINT "chk_categorie_biens_prefixe_code" CHECK ("prefixe_code" ~ '^[A-Z0-9]{1,10}$')`,
    );
  }
}
