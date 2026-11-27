import { EntityManager } from 'typeorm';

/**
 * Atomic increment of a `sequences_codes` counter. It must run inside the transaction
 * that inserts the row using the value: a rollback then releases the number (no gap),
 * and the row lock taken by the upsert serialises concurrent callers (no duplicate).
 */
export async function nextSequenceValue(
  manager: EntityManager,
  key: string,
): Promise<number> {
  const [row] = await manager.query<{ derniere_valeur: number }[]>(
    `INSERT INTO sequences_codes (cle, derniere_valeur)
     VALUES ($1, 1)
     ON CONFLICT (cle) DO UPDATE
     SET derniere_valeur = sequences_codes.derniere_valeur + 1
     RETURNING derniere_valeur`,
    [key],
  );
  return row?.derniere_valeur ?? 1;
}

/**
 * Reserves `count` consecutive values of a counter in one statement and returns the first
 * one (same guarantees as `nextSequenceValue`). Callers locking several keys must do it in
 * a stable order (sorted keys) so that two bulk operations cannot deadlock.
 */
export async function reserveSequenceRange(
  manager: EntityManager,
  key: string,
  count: number,
): Promise<number> {
  const [row] = await manager.query<{ derniere_valeur: number | string }[]>(
    `INSERT INTO sequences_codes (cle, derniere_valeur)
     VALUES ($1, $2)
     ON CONFLICT (cle) DO UPDATE
     SET derniere_valeur = sequences_codes.derniere_valeur + $2
     RETURNING derniere_valeur`,
    [key, count],
  );
  return Number(row?.derniere_valeur ?? count) - count + 1;
}
