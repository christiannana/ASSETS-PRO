import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Aligns `users` and `jetons_reinitialisation` column names on section 4.1 of the
 * specification. Columns are renamed in place (no drop / re-create) to keep existing data.
 */
export class AlignSecurityColumns1795572000000 implements MigrationInterface {
  name = 'AlignSecurityColumns1795572000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" RENAME COLUMN "tentatives_echouees" TO "tentatives_echec"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" RENAME CONSTRAINT "chk_users_tentatives_echouees" TO "chk_users_tentatives_echec"`,
    );
    await queryRunner.query(
      `ALTER TABLE "jetons_reinitialisation" RENAME COLUMN "jeton_hash" TO "token_hash"`,
    );
    await queryRunner.query(
      `ALTER INDEX "uq_jetons_reinitialisation_jeton_hash" RENAME TO "uq_jetons_reinitialisation_token_hash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "jetons_reinitialisation" RENAME COLUMN "expire_le" TO "expires_at"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "jetons_reinitialisation" RENAME COLUMN "expires_at" TO "expire_le"`,
    );
    await queryRunner.query(
      `ALTER INDEX "uq_jetons_reinitialisation_token_hash" RENAME TO "uq_jetons_reinitialisation_jeton_hash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "jetons_reinitialisation" RENAME COLUMN "token_hash" TO "jeton_hash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" RENAME CONSTRAINT "chk_users_tentatives_echec" TO "chk_users_tentatives_echouees"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" RENAME COLUMN "tentatives_echec" TO "tentatives_echouees"`,
    );
  }
}
