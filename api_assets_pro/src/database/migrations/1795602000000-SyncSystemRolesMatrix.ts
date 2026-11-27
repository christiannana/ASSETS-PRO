import { MigrationInterface, QueryRunner } from 'typeorm';
import { PERMISSION_CATALOG } from '../seeds/permissions.catalog';
import { ROLE_MATRIX } from '../seeds/roles.matrix';

/**
 * Grants the current system-role matrix to roles that already exist.
 * Additions only: a permission removed by an administrator is not put back
 * if this migration has already run. Later matrix changes need a new migration.
 * `down()` does not withdraw grants.
 */
export class SyncSystemRolesMatrix1795602000000 implements MigrationInterface {
  name = 'SyncSystemRolesMatrix1795602000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const permission of PERMISSION_CATALOG) {
      await queryRunner.query(
        `INSERT INTO permissions (code, libelle, module)
         SELECT $1::varchar, $2::varchar, $3::varchar
         WHERE NOT EXISTS (
           SELECT 1 FROM permissions
           WHERE lower(code) = lower($1::varchar) AND deleted_at IS NULL
         )`,
        [permission.code, permission.libelle, permission.module],
      );
    }

    for (const role of ROLE_MATRIX) {
      for (const code of role.permissions) {
        await queryRunner.query(
          `INSERT INTO roles_permissions (role_id, permission_id)
           SELECT r.id, p.id
           FROM roles r
           INNER JOIN permissions p
             ON lower(p.code) = lower($2::varchar) AND p.deleted_at IS NULL
           WHERE upper(r.code) = upper($1::varchar)
             AND r.systeme = true
             AND r.deleted_at IS NULL
           ON CONFLICT ON CONSTRAINT pk_roles_permissions DO NOTHING`,
          [role.code, code],
        );
      }
    }
  }

  public async down(): Promise<void> {
    // Additions only. Withdrawing grants would undo choices made after this migration.
  }
}
