const IGNORED = new Set([
  'id',
  'createdAt',
  'updatedAt',
  'deletedAt',
  'version',
  'createdBy',
  'updatedBy',
]);

export interface AuditDiff {
  anciennes: Record<string, unknown> | null;
  nouvelles: Record<string, unknown> | null;
  champs: string[];
}

function stable(value: unknown): string {
  return JSON.stringify(value);
}

/** Keeps only the API fields that actually changed. */
export function auditDiff(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): AuditDiff {
  const keys = new Set([
    ...Object.keys(before ?? {}),
    ...Object.keys(after ?? {}),
  ]);
  const anciennes: Record<string, unknown> = {};
  const nouvelles: Record<string, unknown> = {};
  const champs: string[] = [];
  for (const key of keys) {
    if (IGNORED.has(key)) {
      continue;
    }
    const previous = before?.[key] ?? null;
    const next = after?.[key] ?? null;
    if (stable(previous) === stable(next)) {
      continue;
    }
    if (before) {
      anciennes[key] = previous;
    }
    if (after) {
      nouvelles[key] = next;
    }
    champs.push(key);
  }
  champs.sort();
  return {
    anciennes: before && champs.length > 0 ? anciennes : null,
    nouvelles: after && champs.length > 0 ? nouvelles : null,
    champs,
  };
}
