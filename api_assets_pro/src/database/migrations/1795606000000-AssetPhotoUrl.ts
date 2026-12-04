import { MigrationInterface, QueryRunner } from 'typeorm';

/** Photo URL of an asset. The creator is already stored in created_by. */
export class AssetPhotoUrl1795606000000 implements MigrationInterface {
  name = 'AssetPhotoUrl1795606000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "biens_immos" ADD "url_photo" character varying(2000)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "biens_immos" DROP COLUMN "url_photo"`);
  }
}
