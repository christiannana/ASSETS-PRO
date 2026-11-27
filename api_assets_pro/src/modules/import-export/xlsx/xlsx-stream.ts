import { Logger, StreamableFile } from '@nestjs/common';
import { PassThrough } from 'node:stream';
import * as ExcelJS from 'exceljs';

export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Excel number format of the amounts. */
export const MONEY_FORMAT = '#,##0.00';

const logger = new Logger('XlsxStream');

export type StreamWorkbook = ExcelJS.stream.xlsx.WorkbookWriter;
export type StreamSheet = ExcelJS.Worksheet;

/** `prefix-AAAAMMJJ.xlsx`, restricted to characters that are safe in a header. */
export function exportFileName(prefix: string, date = new Date()): string {
  const safe = prefix.replace(/[^A-Za-z0-9._-]+/g, '-');
  return `${safe}-${date.toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`;
}

export function attachment(fileName: string): string {
  const safe = fileName.replace(/[^A-Za-z0-9._-]+/g, '-');
  return `attachment; filename="${safe}"`;
}

/** Bold header row, frozen, with the given widths. */
export function writeHeader(
  sheet: ExcelJS.Worksheet,
  headers: readonly string[],
  widths?: readonly number[],
): void {
  sheet.columns = headers.map((header, index) => ({
    header,
    key: header,
    width: widths?.[index] ?? Math.max(12, header.length + 2),
  }));
  const row = sheet.getRow(1);
  row.font = { bold: true };
  row.commit();
}

export const DATE_FORMAT = 'yyyy-mm-dd';
export const DATE_TIME_FORMAT = 'yyyy-mm-dd hh:mm';

/** Excel refuses cells of more than 32 767 characters. */
const MAX_CELL_CHARACTERS = 32_000;

/** Number formats of the cells of a row, by 0-based column index. */
export interface ColumnFormats {
  money?: readonly number[];
  date?: readonly number[];
}

/** Appends and flushes a row, applying the amount and date formats to the given columns. */
export function addDataRow(
  sheet: ExcelJS.Worksheet,
  values: readonly unknown[],
  formats: ColumnFormats = {},
): void {
  const row = sheet.addRow(
    values.map((value) =>
      typeof value === 'string' && value.length > MAX_CELL_CHARACTERS
        ? value.slice(0, MAX_CELL_CHARACTERS)
        : value,
    ),
  );
  for (const index of formats.money ?? []) {
    row.getCell(index + 1).numFmt = MONEY_FORMAT;
  }
  const dateColumns = new Set(formats.date ?? []);
  values.forEach((value, index) => {
    if (value instanceof Date) {
      row.getCell(index + 1).numFmt = dateColumns.has(index)
        ? DATE_FORMAT
        : DATE_TIME_FORMAT;
    }
  });
  row.commit();
}

/** Amount stored as `numeric(18,2)` text → number cell (null stays empty). */
export function moneyCell(
  value: string | number | null | undefined,
): number | null {
  return value === null || value === undefined ? null : Number(value);
}

/** `AAAA-MM-JJ` → date cell (UTC midnight, so that no timezone shifts the day). */
export function dateCell(value: string | null | undefined): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

/**
 * Builds a workbook as a stream: rows are written (and flushed) as they are produced, so the
 * memory used does not depend on the number of rows. Every check that can fail with a regular
 * HTTP error must be done before calling this. A failure while writing aborts the
 * connection (the body is incomplete) and is logged; a client leaving stops the production.
 */
export function streamWorkbook(
  fileName: string,
  build: (workbook: StreamWorkbook, aborted: () => boolean) => Promise<void>,
): StreamableFile {
  const output = new PassThrough();
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: output,
    useStyles: true,
    useSharedStrings: false,
  });
  let closed = false;
  output.on('close', () => {
    closed = true;
  });
  void (async () => {
    try {
      await build(workbook, () => closed);
      if (!closed) {
        await workbook.commit();
      }
    } catch (error) {
      logger.error(
        `Échec de la génération de ${fileName} : ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      output.destroy(error instanceof Error ? error : new Error(String(error)));
    }
  })();
  return new StreamableFile(output, {
    type: XLSX_MIME,
    disposition: attachment(fileName),
  });
}
