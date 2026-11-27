import { MigrationInterface, QueryRunner } from 'typeorm';

/** Case-insensitive uniqueness of (marque, numero_serie) among live assets. */
export class UniqueAssetSerial1795603000000 implements MigrationInterface {
  name = 'UniqueAssetSerial1795603000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_biens_immos_marque_numero_serie"
       ON "biens_immos" (lower(coalesce("marque", '')), lower("numero_serie"))
       WHERE "deleted_at" IS NULL AND "numero_serie" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "uq_biens_immos_marque_numero_serie"`);
  }
}
