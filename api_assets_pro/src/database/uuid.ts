/**
 * PostgreSQL 18 native default for every uuid primary key.
 * Centralised so entities and the migration stay on the same expression.
 */
export const UUID_V7_DEFAULT = 'uuidv7()';
