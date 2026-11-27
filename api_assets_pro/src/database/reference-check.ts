import { UnprocessableEntityException } from '@nestjs/common';
import { EntityManager } from 'typeorm';

/** Soft-deletable tables whose ids can be referenced from a request body. */
export type ReferenceTable =
  'roles' | 'permissions' | 'sites' | 'services' | 'centres_couts';

/** Ids that do not match a non-deleted row of the table. */
export async function findMissingIds(
  manager: EntityManager,
  table: ReferenceTable,
  ids: readonly string[],
): Promise<string[]> {
  if (ids.length === 0) {
    return [];
  }
  const rows = await manager.query<{ id: string }[]>(
    `SELECT id FROM "${table}" WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
    [ids],
  );
  const found = new Set(rows.map((row) => row.id));
  return ids.filter((id) => !found.has(id));
}

/** Throws a 422 naming the field and the unknown ids when some references do not exist. */
export async function assertReferencesExist(
  manager: EntityManager,
  table: ReferenceTable,
  ids: readonly string[],
  field: string,
  message: string,
): Promise<void> {
  const missing = await findMissingIds(manager, table, ids);
  if (missing.length > 0) {
    throw new UnprocessableEntityException({
      message,
      details: { champ: field, idsInconnus: missing },
    });
  }
}
