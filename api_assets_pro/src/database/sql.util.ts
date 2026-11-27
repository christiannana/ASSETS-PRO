/** Builds the SQL expression of a CHECK constraint restricting a varchar column to enum values. */
export function enumCheck(
  column: string,
  enumObject: Record<string, string>,
): string {
  const values = Object.values(enumObject)
    .map((value) => `'${value.replace(/'/g, "''")}'`)
    .join(', ');
  return `"${column}" IN (${values})`;
}

/** Escapes `%`, `_` and `\` so user input is matched literally inside a LIKE / ILIKE pattern. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
