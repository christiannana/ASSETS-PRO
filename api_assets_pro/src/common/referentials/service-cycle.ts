/**
 * True when `newParentId` is the service itself or one of its descendants.
 * `parentOf` returns the parent of a service, or null at the root.
 */
export function createsServiceCycle(
  serviceId: string,
  newParentId: string | null,
  parentOf: (id: string) => string | null | undefined,
): boolean {
  if (newParentId === null) {
    return false;
  }
  const seen = new Set<string>();
  let current: string | null = newParentId;
  while (current) {
    if (current === serviceId || seen.has(current)) {
      return true;
    }
    seen.add(current);
    current = parentOf(current) ?? null;
  }
  return false;
}

/** One recursive query: the new parent, then its ancestors, must not include the service. */
export const SERVICE_CYCLE_SQL = `
  WITH RECURSIVE ascendants AS (
    SELECT id, parent_id
    FROM services
    WHERE id = $1 AND deleted_at IS NULL
    UNION ALL
    SELECT s.id, s.parent_id
    FROM services s
    INNER JOIN ascendants a ON s.id = a.parent_id
    WHERE s.deleted_at IS NULL
  )
  SELECT EXISTS (SELECT 1 FROM ascendants WHERE id = $2) AS cycle
`;
