/** A cell of the uploaded workbook, reduced to what the import understands. */
export type RawCell =
  | { kind: 'empty' }
  | { kind: 'text'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'date'; value: string }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'error'; message: string };

export const EMPTY_CELL: RawCell = { kind: 'empty' };

// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Removes the control characters (NUL included, rejected by PostgreSQL) and trims. */
export function cleanText(value: string): string {
  return value.replace(CONTROL_CHARACTERS, '').trim();
}

function textCell(value: string): RawCell {
  const cleaned = cleanText(value);
  return cleaned === '' ? EMPTY_CELL : { kind: 'text', value: cleaned };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Converts an ExcelJS cell value (any shape) into a `RawCell`. */
export function readCell(value: unknown): RawCell {
  if (value === null || value === undefined) {
    return EMPTY_CELL;
  }
  if (typeof value === 'string') {
    return textCell(value);
  }
  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? { kind: 'number', value }
      : { kind: 'error', message: 'valeur numérique invalide' };
  }
  if (typeof value === 'boolean') {
    return { kind: 'boolean', value };
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? { kind: 'error', message: 'date invalide' }
      : { kind: 'date', value: value.toISOString().slice(0, 10) };
  }
  if (isRecord(value)) {
    if (Array.isArray(value.richText)) {
      return textCell(
        value.richText
          .map((part: unknown) =>
            isRecord(part) && typeof part.text === 'string' ? part.text : '',
          )
          .join(''),
      );
    }
    if (typeof value.error === 'string') {
      return { kind: 'error', message: `cellule en erreur (${value.error})` };
    }
    if ('formula' in value || 'sharedFormula' in value) {
      if (value.result === undefined || value.result === null) {
        return {
          kind: 'error',
          message: 'formule sans résultat calculé (enregistrez le fichier)',
        };
      }
      return readCell(value.result);
    }
    if (typeof value.text === 'string') {
      return textCell(value.text);
    }
  }
  return { kind: 'error', message: 'type de cellule non pris en charge' };
}
