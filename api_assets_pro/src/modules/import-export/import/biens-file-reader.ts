import { EMPTY_CELL, RawCell } from '../xlsx/cell-values';
import { countXlsxSheets, readXlsxSheet, XlsxReadError } from '../xlsx/xlsx-sheet-reader';
import { assertSafeXlsxArchive, ZipGuardError } from '../xlsx/zip-guard';
import {
  BIENS_COLUMN_KEYS,
  BIENS_REQUIRED_KEYS,
  BIENS_SHEET,
  MAX_IMPORT_ROWS,
  MAX_IMPORT_SHEETS,
  normalizeHeader,
} from './biens-columns';

/** The file itself cannot be imported (not a workbook, wrong columns, too many rows…). */
export class ImportFileError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ReadRow {
  /** Row number in the sheet (1 = headers). */
  ligne: number;
  cells: Record<string, RawCell>;
}

/** Upper bound of the rows scanned, empty ones included (blank formatted rows). */
const MAX_SCANNED_ROWS = 200_000;
const MAX_LISTED_HEADERS = 10;

function headerMap(cells: Map<number, RawCell>): Map<number, string> {
  const columns = new Map<number, string>();
  const seen = new Set<string>();
  const unknown: string[] = [];
  const duplicated: string[] = [];
  for (const [column, cell] of cells) {
    const raw =
      cell.kind === 'text'
        ? cell.value
        : cell.kind === 'number'
          ? String(cell.value)
          : '';
    const key = normalizeHeader(raw);
    if (!BIENS_COLUMN_KEYS.has(key)) {
      unknown.push(raw === '' ? `colonne ${column}` : raw);
      continue;
    }
    if (seen.has(key)) {
      duplicated.push(key);
      continue;
    }
    seen.add(key);
    columns.set(column, key);
  }
  if (unknown.length > 0) {
    throw new ImportFileError(
      'COLONNES_INCONNUES',
      `Colonnes non reconnues : ${unknown.slice(0, MAX_LISTED_HEADERS).join(', ')}. Utilisez le modèle fourni (le code du bien est généré automatiquement et ne s’importe pas).`,
    );
  }
  if (duplicated.length > 0) {
    throw new ImportFileError(
      'COLONNES_EN_DOUBLE',
      `Colonnes présentes plusieurs fois : ${duplicated.join(', ')}.`,
    );
  }
  const missing = BIENS_REQUIRED_KEYS.filter((key) => !seen.has(key));
  if (missing.length > 0) {
    throw new ImportFileError(
      'COLONNES_MANQUANTES',
      `Colonnes obligatoires manquantes : ${missing.join(', ')}.`,
    );
  }
  return columns;
}

/**
 * Reads the « Biens » sheet of an uploaded workbook as a stream (the sheet is never
 * materialized as a whole) after the archive has been inspected. Empty rows are skipped; at
 * most `MAX_IMPORT_ROWS` data rows are accepted.
 */
export async function readBiensFile(buffer: Buffer): Promise<ReadRow[]> {
  try {
    await assertSafeXlsxArchive(buffer);
  } catch (error) {
    if (error instanceof ZipGuardError) {
      throw new ImportFileError('FICHIER_INVALIDE', error.message);
    }
    throw error;
  }
  const sheets = await countXlsxSheets(buffer);
  if (sheets > MAX_IMPORT_SHEETS) {
    throw new ImportFileError(
      'TROP_DE_FEUILLES',
      `Le classeur ne doit pas contenir plus de ${MAX_IMPORT_SHEETS} feuilles.`,
    );
  }
  const rows: ReadRow[] = [];
  let columns: Map<number, string> | null = null;
  let scanned = 0;
  try {
    for await (const row of readXlsxSheet(buffer, BIENS_SHEET)) {
      scanned += 1;
      if (scanned > MAX_SCANNED_ROWS) {
        throw new ImportFileError(
          'FICHIER_TROP_LONG',
          'La feuille contient un nombre anormal de lignes.',
        );
      }
      if (row.cells.size === 0) {
        continue;
      }
      if (columns === null) {
        columns = headerMap(row.cells);
        continue;
      }
      if (rows.length >= MAX_IMPORT_ROWS) {
        throw new ImportFileError(
          'TROP_DE_LIGNES',
          `Le fichier dépasse la limite de ${MAX_IMPORT_ROWS.toLocaleString('fr-FR')} lignes de données.`,
        );
      }
      const byKey: Record<string, RawCell> = {};
      for (const [column, key] of columns) {
        byKey[key] = row.cells.get(column) ?? EMPTY_CELL;
      }
      rows.push({ ligne: row.number, cells: byKey });
    }
  } catch (error) {
    if (error instanceof ImportFileError) {
      throw error;
    }
    if (error instanceof XlsxReadError) {
      throw new ImportFileError(error.code, error.message);
    }
    throw new ImportFileError(
      'FICHIER_ILLISIBLE',
      'Le classeur Excel est illisible ou endommagé.',
    );
  }
  if (columns === null) {
    throw new ImportFileError(
      'FEUILLE_VIDE',
      `La feuille « ${BIENS_SHEET} » est vide.`,
    );
  }
  if (rows.length === 0) {
    throw new ImportFileError(
      'AUCUNE_LIGNE',
      'Le fichier ne contient aucune ligne de données.',
    );
  }
  return rows;
}
