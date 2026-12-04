import { Readable } from 'node:stream';
import { SaxesParser, SaxesTagPlain } from 'saxes';
import { RawCell, readCell } from './cell-values';
import { openZipEntry, readZipDirectory, ZipEntry } from './zip-guard';

/** A worksheet cannot be read (missing part, malformed XML, unknown sheet…). */
export class XlsxReadError extends Error {
  constructor(
    readonly code: 'FEUILLE_INTROUVABLE' | 'FICHIER_ILLISIBLE',
    message: string,
  ) {
    super(message);
  }
}

export interface SheetRow {
  /** Row number in the sheet (1-based). */
  number: number;
  /** Non-empty cells by column (1-based). Columns past `MAX_READ_COLUMN` are ignored. */
  cells: Map<number, RawCell>;
}

/** The template has 27 columns: nothing useful lives past this one. */
export const MAX_READ_COLUMN = 200;

const WORKBOOK_PATH = 'xl/workbook.xml';
const RELS_PATH = 'xl/_rels/workbook.xml.rels';
const DEFAULT_SHARED_STRINGS = 'xl/sharedStrings.xml';
const DEFAULT_STYLES = 'xl/styles.xml';

const BUILTIN_DATE_FORMATS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
  45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58,
]);

const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;
const MAX_SERIAL = 2_958_465;
const MS_1904_OFFSET_DAYS = 1462;

/** Feeds the XML of a stream to a SAX parser. */
async function parseXml(
  stream: Readable,
  handlers: {
    open?: (tag: SaxesTagPlain) => void;
    text?: (text: string) => void;
    close?: (tag: SaxesTagPlain) => void;
  },
): Promise<void> {
  const parser = new SaxesParser();
  let failure: Error | null = null;
  parser.on('error', (error: Error) => {
    failure = error;
  });
  if (handlers.open) {
    parser.on('opentag', handlers.open);
  }
  if (handlers.text) {
    parser.on('text', handlers.text);
  }
  if (handlers.close) {
    parser.on('closetag', handlers.close);
  }
  stream.setEncoding('utf8');
  try {
    for await (const chunk of stream) {
      parser.write(chunk as string);
      if (failure) {
        throw new Error('xml');
      }
    }
    parser.close();
    if (failure) {
      throw new Error('xml');
    }
  } catch (error) {
    if (error instanceof XlsxReadError) {
      throw error;
    }
    throw new XlsxReadError(
      'FICHIER_ILLISIBLE',
      'Le classeur Excel est illisible ou endommagé.',
    );
  } finally {
    stream.destroy();
  }
}

function attribute(tag: SaxesTagPlain, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = tag.attributes[name];
    if (typeof value === 'string') {
      return value;
    }
  }
  return undefined;
}

function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function resolveTarget(target: string): string {
  return target.startsWith('/')
    ? target.slice(1)
    : `xl/${target}`.replace(/\/\.\//g, '/');
}

/** Does a number format (custom or built-in) describe a date or a time? */
export function isDateFormat(code: string): boolean {
  const stripped = code
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '')
    .replace(/_./g, '')
    .replace(/\*./g, '');
  return /[ymdhs]/i.test(stripped);
}

/** Excel serial date → `AAAA-MM-JJ` (the time of the day is dropped). */
export function serialToIsoDate(
  serial: number,
  date1904: boolean,
): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > MAX_SERIAL) {
    return null;
  }
  const days = Math.floor(serial) + (date1904 ? MS_1904_OFFSET_DAYS : 0);
  return new Date(EXCEL_EPOCH_UTC + days * DAY_MS).toISOString().slice(0, 10);
}

function columnIndex(reference: string | undefined): number | null {
  const match = /^([A-Z]{1,3})\d*$/i.exec(reference ?? '');
  if (!match) {
    return null;
  }
  let index = 0;
  for (const letter of match[1].toUpperCase()) {
    index = index * 26 + (letter.charCodeAt(0) - 64);
  }
  return index;
}

class Workbook {
  constructor(
    private readonly buffer: Buffer,
    private readonly entries: Map<string, ZipEntry>,
  ) {}

  has(path: string): boolean {
    return this.entries.has(path);
  }

  open(path: string): Readable {
    const entry = this.entries.get(path);
    if (!entry) {
      throw new XlsxReadError(
        'FICHIER_ILLISIBLE',
        'Le classeur Excel est illisible ou endommagé.',
      );
    }
    return openZipEntry(this.buffer, entry);
  }
}

interface WorkbookInfo {
  sheets: { name: string; relationId: string }[];
  date1904: boolean;
}

async function readWorkbookInfo(workbook: Workbook): Promise<WorkbookInfo> {
  const info: WorkbookInfo = { sheets: [], date1904: false };
  await parseXml(workbook.open(WORKBOOK_PATH), {
    open: (tag) => {
      if (tag.name === 'sheet') {
        const name = attribute(tag, 'name');
        const relationId = attribute(tag, 'r:id', 'id');
        if (name !== undefined && relationId !== undefined) {
          info.sheets.push({ name, relationId });
        }
      } else if (tag.name === 'workbookPr') {
        const flag = attribute(tag, 'date1904');
        info.date1904 = flag === '1' || flag === 'true';
      }
    },
  });
  return info;
}

async function readRelationships(
  workbook: Workbook,
): Promise<Map<string, { target: string; type: string }>> {
  const relations = new Map<string, { target: string; type: string }>();
  if (!workbook.has(RELS_PATH)) {
    return relations;
  }
  await parseXml(workbook.open(RELS_PATH), {
    open: (tag) => {
      if (tag.name === 'Relationship') {
        const id = attribute(tag, 'Id');
        const target = attribute(tag, 'Target');
        if (id !== undefined && target !== undefined) {
          relations.set(id, {
            target: resolveTarget(target),
            type: attribute(tag, 'Type') ?? '',
          });
        }
      }
    },
  });
  return relations;
}

async function readSharedStrings(
  workbook: Workbook,
  path: string,
): Promise<string[]> {
  const strings: string[] = [];
  if (!workbook.has(path)) {
    return strings;
  }
  let current: string[] | null = null;
  let inText = false;
  let phonetic = 0;
  await parseXml(workbook.open(path), {
    open: (tag) => {
      if (tag.name === 'si') {
        current = [];
      } else if (tag.name === 'rPh') {
        phonetic += 1;
      } else if (tag.name === 't' && current && phonetic === 0) {
        inText = true;
      }
    },
    text: (text) => {
      if (inText && current) {
        current.push(text);
      }
    },
    close: (tag) => {
      if (tag.name === 't') {
        inText = false;
      } else if (tag.name === 'rPh') {
        phonetic -= 1;
      } else if (tag.name === 'si' && current) {
        strings.push(current.join(''));
        current = null;
      }
    },
  });
  return strings;
}

/** Indexes (in `cellXfs`) of the cell formats that display a date. */
async function readDateStyles(
  workbook: Workbook,
  path: string,
): Promise<Set<number>> {
  const dateStyles = new Set<number>();
  if (!workbook.has(path)) {
    return dateStyles;
  }
  const customDates = new Set<number>();
  let inCellXfs = false;
  let index = 0;
  await parseXml(workbook.open(path), {
    open: (tag) => {
      if (tag.name === 'numFmt') {
        const id = Number(attribute(tag, 'numFmtId'));
        const code = attribute(tag, 'formatCode');
        if (Number.isInteger(id) && code !== undefined && isDateFormat(code)) {
          customDates.add(id);
        }
      } else if (tag.name === 'cellXfs') {
        inCellXfs = true;
      } else if (tag.name === 'xf' && inCellXfs) {
        const id = Number(attribute(tag, 'numFmtId') ?? 0);
        if (BUILTIN_DATE_FORMATS.has(id) || customDates.has(id)) {
          dateStyles.add(index);
        }
        index += 1;
      }
    },
    close: (tag) => {
      if (tag.name === 'cellXfs') {
        inCellXfs = false;
      }
    },
  });
  return dateStyles;
}

/**
 * Reads one worksheet of an already inspected archive (see `assertSafeXlsxArchive`) row by
 * row, as a stream: only the shared strings and the styles are held in memory. Returns the
 * rows lazily; stopping the iteration releases the underlying streams.
 */
/** Number of worksheets declared in the workbook. */
export async function countXlsxSheets(buffer: Buffer): Promise<number> {
  const entries = new Map(readZipDirectory(buffer).map((entry) => [entry.name, entry]));
  const workbook = new Workbook(buffer, entries);
  const info = await readWorkbookInfo(workbook);
  return info.sheets.length;
}

export async function* readXlsxSheet(
  buffer: Buffer,
  sheetName: string,
): AsyncGenerator<SheetRow> {
  const entries = new Map(
    readZipDirectory(buffer).map((entry) => [entry.name, entry]),
  );
  const workbook = new Workbook(buffer, entries);
  const info = await readWorkbookInfo(workbook);
  const relations = await readRelationships(workbook);
  const wanted = normalizeName(sheetName);
  const sheet = info.sheets.find((item) => normalizeName(item.name) === wanted);
  const sheetPath = sheet ? relations.get(sheet.relationId)?.target : undefined;
  if (!sheet || !sheetPath || !workbook.has(sheetPath)) {
    throw new XlsxReadError(
      'FEUILLE_INTROUVABLE',
      `La feuille « ${sheetName} » est introuvable dans le classeur.`,
    );
  }
  const typed = (suffix: string, fallback: string): string =>
    [...relations.values()].find((relation) => relation.type.endsWith(suffix))
      ?.target ?? fallback;
  const strings = await readSharedStrings(
    workbook,
    typed('/sharedStrings', DEFAULT_SHARED_STRINGS),
  );
  const dateStyles = await readDateStyles(
    workbook,
    typed('/styles', DEFAULT_STYLES),
  );

  const stream = workbook.open(sheetPath);
  const pending: SheetRow[] = [];
  let row: SheetRow | null = null;
  let lastRow = 0;
  let lastColumn = 0;
  let cell: {
    column: number | null;
    type: string;
    style: number;
    value: string[];
    hasFormula: boolean;
    hasValue: boolean;
  } | null = null;
  let capture = false;
  let inInlineString = false;

  const finishCell = (): void => {
    if (!row || !cell) {
      return;
    }
    const column = cell.column;
    if (column !== null && column <= MAX_READ_COLUMN) {
      const raw = cell.value.join('');
      const parsed = decodeCell(cell, raw);
      if (parsed.kind !== 'empty') {
        row.cells.set(column, parsed);
      }
    }
    cell = null;
  };

  const decodeCell = (
    current: NonNullable<typeof cell>,
    raw: string,
  ): RawCell => {
    if (current.type === 'inlineStr') {
      return readCell(raw);
    }
    if (!current.hasValue) {
      return current.hasFormula
        ? {
            kind: 'error',
            message: 'formule sans résultat calculé (enregistrez le fichier)',
          }
        : { kind: 'empty' };
    }
    switch (current.type) {
      case 's': {
        const text = strings[Number(raw)];
        return text === undefined
          ? { kind: 'error', message: 'chaîne partagée introuvable' }
          : readCell(text);
      }
      case 'str':
        return readCell(raw);
      case 'b':
        return { kind: 'boolean', value: raw.trim() === '1' };
      case 'e':
        return { kind: 'error', message: `cellule en erreur (${raw.trim()})` };
      case 'd': {
        const day = raw.trim().slice(0, 10);
        return /^\d{4}-\d{2}-\d{2}$/.test(day)
          ? { kind: 'date', value: day }
          : { kind: 'error', message: 'date invalide' };
      }
      default: {
        const value = Number(raw);
        if (!Number.isFinite(value)) {
          return { kind: 'error', message: 'valeur numérique invalide' };
        }
        if (dateStyles.has(current.style)) {
          const day = serialToIsoDate(value, info.date1904);
          return day
            ? { kind: 'date', value: day }
            : { kind: 'error', message: 'date invalide' };
        }
        return { kind: 'number', value };
      }
    }
  };

  const parser = new SaxesParser();
  let failure: Error | null = null;
  parser.on('error', (error: Error) => {
    failure = error;
  });
  const handlers: {
    open: (tag: SaxesTagPlain) => void;
    text: (text: string) => void;
    close: (tag: SaxesTagPlain) => void;
  } = {
    open: (tag) => {
      switch (tag.name) {
        case 'row': {
          const number = Number(attribute(tag, 'r'));
          lastRow =
            Number.isInteger(number) && number > 0 ? number : lastRow + 1;
          lastColumn = 0;
          row = { number: lastRow, cells: new Map() };
          break;
        }
        case 'c':
          if (row) {
            const column = columnIndex(attribute(tag, 'r')) ?? lastColumn + 1;
            lastColumn = column;
            cell = {
              column,
              type: attribute(tag, 't') ?? 'n',
              style: Number(attribute(tag, 's') ?? 0),
              value: [],
              hasFormula: false,
              hasValue: false,
            };
          }
          break;
        case 'f':
          if (cell) {
            cell.hasFormula = true;
          }
          break;
        case 'v':
          if (cell) {
            cell.hasValue = true;
            capture = true;
          }
          break;
        case 'is':
          inInlineString = true;
          break;
        case 't':
          if (cell && inInlineString) {
            capture = true;
          }
          break;
        default:
          break;
      }
    },
    text: (text) => {
      if (capture && cell) {
        cell.value.push(text);
      }
    },
    close: (tag) => {
      switch (tag.name) {
        case 'v':
        case 't':
          capture = false;
          break;
        case 'is':
          inInlineString = false;
          break;
        case 'c':
          finishCell();
          break;
        case 'row':
          if (row) {
            pending.push(row);
            row = null;
          }
          break;
        default:
          break;
      }
    },
  };
  parser.on('opentag', handlers.open);
  parser.on('text', handlers.text);
  parser.on('closetag', handlers.close);
  stream.setEncoding('utf8');
  const unreadable = () =>
    new XlsxReadError(
      'FICHIER_ILLISIBLE',
      'Le classeur Excel est illisible ou endommagé.',
    );
  try {
    // Pull-based: the next chunk is only read once the consumer took the rows of the last one.
    for await (const chunk of stream) {
      parser.write(chunk as string);
      if (failure) {
        throw unreadable();
      }
      while (pending.length > 0) {
        yield pending.shift() as SheetRow;
      }
    }
    parser.close();
    if (failure) {
      throw unreadable();
    }
    while (pending.length > 0) {
      yield pending.shift() as SheetRow;
    }
  } catch (error) {
    throw error instanceof XlsxReadError ? error : unreadable();
  } finally {
    stream.destroy();
  }
}
