import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Switches every uuid primary key default from `gen_random_uuid()` to the native
 * PostgreSQL 18 function `uuidv7()`. Existing identifiers are left untouched.
 */
export class UseUuidV7Defaults1795600000000 implements MigrationInterface {
  name = 'UseUuidV7Defaults1795600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $uuidv7$
      DECLARE
        version_num integer;
        column_row record;
      BEGIN
        version_num := current_setting('server_version_num')::integer;
        IF version_num < 180000 THEN
          RAISE EXCEPTION
            'PostgreSQL 18 ou supérieur est requis pour uuidv7() (version détectée : %).',
            current_setting('server_version');
        END IF;

        FOR column_row IN
          SELECT table_schema, table_name, column_name
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND column_name = 'id'
            AND udt_name = 'uuid'
            AND table_name <> 'migrations'
        LOOP
          EXECUTE format(
            'ALTER TABLE %I.%I ALTER COLUMN %I SET DEFAULT uuidv7()',
            column_row.table_schema,
            column_row.table_name,
            column_row.column_name
          );
        END LOOP;
      END
      $uuidv7$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $uuidv4$
      DECLARE
        column_row record;
      BEGIN
        FOR column_row IN
          SELECT table_schema, table_name, column_name
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND column_name = 'id'
            AND udt_name = 'uuid'
            AND table_name <> 'migrations'
        LOOP
          EXECUTE format(
            'ALTER TABLE %I.%I ALTER COLUMN %I SET DEFAULT gen_random_uuid()',
            column_row.table_schema,
            column_row.table_name,
            column_row.column_name
          );
        END LOOP;
      END
      $uuidv4$;
    `);
  }
}
