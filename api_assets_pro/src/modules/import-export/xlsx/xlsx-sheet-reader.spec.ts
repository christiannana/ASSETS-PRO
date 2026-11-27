import * as ExcelJS from 'exceljs';
import {
  isDateFormat,
  readXlsxSheet,
  serialToIsoDate,
  SheetRow,
  XlsxReadError,
} from './xlsx-sheet-reader';

async function build(
  fill: (workbook: ExcelJS.Workbook) => void,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  fill(workbook);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

async function collect(
  buffer: Buffer,
  sheet: string,
): Promise<Record<number, SheetRow>> {
  const rows: Record<number, SheetRow> = {};
  for await (const row of readXlsxSheet(buffer, sheet)) {
    rows[row.number] = row;
  }
  return rows;
}

describe('xlsx-sheet-reader', () => {
  it('reads texts, numbers, booleans, dates, rich texts and formula results', async () => {
    const buffer = await build((workbook) => {
      const sheet = workbook.addWorksheet('Biens');
      sheet.addRow(['Nom', 'Montant', 'Actif', 'Date']);
      sheet.addRow([
        'Écran & <clavier>',
        1234.5,
        true,
        new Date(Date.UTC(2024, 2, 15)),
      ]);
      sheet.getCell('A3').value = {
        richText: [{ text: 'Rich ' }, { text: 'text', font: { bold: true } }],
      };
      sheet.getCell('B3').value = { formula: 'B2*2', result: 2469 };
      sheet.getCell('D3').value = { formula: 'A1', result: undefined };
      sheet.getCell('C5').value = 'ligne 5';
    });
    const rows = await collect(buffer, 'biens');
    expect(rows[1].cells.get(1)).toEqual({ kind: 'text', value: 'Nom' });
    expect(rows[2].cells.get(1)).toEqual({
      kind: 'text',
      value: 'Écran & <clavier>',
    });
    expect(rows[2].cells.get(2)).toEqual({ kind: 'number', value: 1234.5 });
    expect(rows[2].cells.get(3)).toEqual({ kind: 'boolean', value: true });
    expect(rows[2].cells.get(4)).toEqual({ kind: 'date', value: '2024-03-15' });
    expect(rows[3].cells.get(1)).toEqual({ kind: 'text', value: 'Rich text' });
    expect(rows[3].cells.get(2)).toEqual({ kind: 'number', value: 2469 });
    expect(rows[3].cells.get(4)?.kind).toBe('error');
    expect(rows[4]).toBeUndefined();
    expect(rows[5].cells.get(3)).toEqual({ kind: 'text', value: 'ligne 5' });
  });

  it('throws FEUILLE_INTROUVABLE for an unknown sheet', async () => {
    const buffer = await build((workbook) => {
      workbook.addWorksheet('Autre').addRow(['x']);
    });
    await expect(collect(buffer, 'Biens')).rejects.toMatchObject({
      code: 'FEUILLE_INTROUVABLE',
    });
  });

  it('stops reading when the consumer stops iterating', async () => {
    const buffer = await build((workbook) => {
      const sheet = workbook.addWorksheet('Biens');
      for (let index = 0; index < 500; index += 1) {
        sheet.addRow([`ligne ${index}`]);
      }
    });
    let seen = 0;
    for await (const row of readXlsxSheet(buffer, 'Biens')) {
      seen += 1;
      if (row.number === 3) {
        break;
      }
    }
    expect(seen).toBe(3);
  });

  it('exposes the error type', () => {
    expect(new XlsxReadError('FICHIER_ILLISIBLE', 'x').code).toBe(
      'FICHIER_ILLISIBLE',
    );
  });

  describe('serialToIsoDate', () => {
    it('converts 1900 and 1904 serials', () => {
      expect(serialToIsoDate(45366, false)).toBe('2024-03-15');
      expect(serialToIsoDate(45366.75, false)).toBe('2024-03-15');
      expect(serialToIsoDate(45366 - 1462, true)).toBe('2024-03-15');
    });

    it('rejects out-of-range serials', () => {
      expect(serialToIsoDate(0, false)).toBeNull();
      expect(serialToIsoDate(-5, false)).toBeNull();
      expect(serialToIsoDate(99_999_999, false)).toBeNull();
      expect(serialToIsoDate(Number.NaN, false)).toBeNull();
    });
  });

  describe('isDateFormat', () => {
    it('recognizes date formats and ignores literals', () => {
      expect(isDateFormat('yyyy-mm-dd')).toBe(true);
      expect(isDateFormat('dd/mm/yyyy hh:mm')).toBe(true);
      expect(isDateFormat('0.00')).toBe(false);
      expect(isDateFormat('#,##0 "days"')).toBe(false);
      expect(isDateFormat('[Red]0.00')).toBe(false);
    });
  });
});
