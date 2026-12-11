import { MigrationInterface, QueryRunner } from 'typeorm';

/** Download URL of the photo taken during an inventory observation. */
export class InventoryPhotoUrl1795607000000 implements MigrationInterface {
  name = 'InventoryPhotoUrl1795607000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "inventaires" ADD "url_photo" character varying(2000)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "inventaires" DROP COLUMN "url_photo"`,
    );
  }
}
