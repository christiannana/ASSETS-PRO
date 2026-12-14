import * as ExcelJS from 'exceljs';
import { BIENS_COLUMNS, MAX_IMPORT_ROWS } from './biens-columns';
import { ImportFileError, readBiensFile } from './biens-file-reader';

const HEADERS = BIENS_COLUMNS.map((column) => column.key);

async function workbookBuffer(
  build: (workbook: ExcelJS.Workbook) => void,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  build(workbook);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function minimalRow(index: number): (string | number | Date)[] {
  const values: (string | number | Date)[] = HEADERS.map(() => '');
  values[HEADERS.indexOf('code_bien')] = `KHB-${index}`;
  values[HEADERS.indexOf('designation')] = `Bien ${index}`;
  values[HEADERS.indexOf('categorie')] = 'INFO';
  values[HEADERS.indexOf('site')] = 'SIEGE';
  values[HEADERS.indexOf('zone')] = 'ETAGE-1';
  values[HEADERS.indexOf('emplacement')] = 'BUREAU-12';
  values[HEADERS.indexOf('date_acquisition')] = new Date(
    '2025-03-15T00:00:00.000Z',
  );
  values[HEADERS.indexOf('valeur_acquisition')] = 1000 + index;
  return values;
}

async function expectFailure(
  buffer: Buffer,
  code: string,
  message?: RegExp,
): Promise<void> {
  const error = await readBiensFile(buffer).then(
    () => null,
    (failure: unknown) => failure,
  );
  expect(error).toBeInstanceOf(ImportFileError);
  expect((error as ImportFileError).code).toBe(code);
  if (message) {
    expect((error as ImportFileError).message).toMatch(message);
  }
}

describe('readBiensFile', () => {
  it('lit les lignes de la feuille Biens, ignore les lignes vides et conserve les numéros de ligne', async () => {
    const buffer = await workbookBuffer((workbook) => {
      workbook.addWorksheet('Listes').addRow(['ignorée']);
      const sheet = workbook.addWorksheet('Biens');
      sheet.addRow(HEADERS);
      sheet.addRow(minimalRow(1));
      sheet.addRow([]);
      sheet.addRow(minimalRow(2));
    });
    const rows = await readBiensFile(buffer);
    expect(rows.map((row) => row.ligne)).toEqual([2, 4]);
    expect(rows[0].cells.designation).toEqual({
      kind: 'text',
      value: 'Bien 1',
    });
    expect(rows[0].cells.date_acquisition).toEqual({
      kind: 'date',
      value: '2025-03-15',
    });
    expect(rows[0].cells.valeur_acquisition).toEqual({
      kind: 'number',
      value: 1001,
    });
    expect(rows[0].cells.marque).toEqual({ kind: 'empty' });
  });

  it('accepte des en-têtes avec accents, majuscules, espaces et astérisque, dans un ordre quelconque', async () => {
    const buffer = await workbookBuffer((workbook) => {
      const sheet = workbook.addWorksheet('biens');
      const headers = HEADERS.map((header) =>
        header === 'designation'
          ? 'Désignation *'
          : header === 'date_acquisition'
            ? 'Date Acquisition'
            : header.toUpperCase(),
      ).reverse();
      sheet.addRow(headers);
      sheet.addRow(minimalRow(1).reverse());
    });
    const rows = await readBiensFile(buffer);
    expect(rows).toHaveLength(1);
    expect(rows[0].cells.designation).toEqual({
      kind: 'text',
      value: 'Bien 1',
    });
  });

  it('refuse une colonne inconnue en citant le modèle', async () => {
    const buffer = await workbookBuffer((workbook) => {
      const sheet = workbook.addWorksheet('Biens');
      sheet.addRow([...HEADERS, 'quantite']);
      sheet.addRow(minimalRow(1));
    });
    await expectFailure(buffer, 'COLONNES_INCONNUES', /quantite/);
  });

  it('refuse un fichier auquel il manque des colonnes obligatoires', async () => {
    const buffer = await workbookBuffer((workbook) => {
      const sheet = workbook.addWorksheet('Biens');
      sheet.addRow(['designation', 'site']);
      sheet.addRow(['x', 'y']);
    });
    await expectFailure(buffer, 'COLONNES_MANQUANTES', /categorie/);
  });

  it('refuse une colonne en double', async () => {
    const buffer = await workbookBuffer((workbook) => {
      const sheet = workbook.addWorksheet('Biens');
      sheet.addRow([...HEADERS, 'Designation']);
    });
    await expectFailure(buffer, 'COLONNES_EN_DOUBLE', /designation/);
  });

  it('refuse un classeur sans feuille Biens, sans données ou une feuille vide', async () => {
    await expectFailure(
      await workbookBuffer((workbook) => {
        workbook.addWorksheet('Autre').addRow(HEADERS);
      }),
      'FEUILLE_INTROUVABLE',
    );
    await expectFailure(
      await workbookBuffer((workbook) => {
        workbook.addWorksheet('Biens').addRow(HEADERS);
      }),
      'AUCUNE_LIGNE',
    );
    await expectFailure(
      await workbookBuffer((workbook) => {
        workbook.addWorksheet('Biens');
      }),
      'FEUILLE_VIDE',
    );
  });

  it('refuse un fichier qui n’est pas un classeur Excel', async () => {
    await expectFailure(
      Buffer.from('nom;prenom\nA;B\n'.repeat(50)),
      'FICHIER_INVALIDE',
    );
  });

  it('refuse un classeur de plus de deux feuilles', async () => {
    await expectFailure(
      await workbookBuffer((workbook) => {
        workbook.addWorksheet('Biens').addRow(HEADERS);
        workbook.addWorksheet('Instructions');
        workbook.addWorksheet('Autre');
      }),
      'TROP_DE_FEUILLES',
    );
  });

  it('accepte exactement 2 500 lignes et refuse la 2 501e', async () => {
    const build = (count: number) =>
      workbookBuffer((workbook) => {
        const sheet = workbook.addWorksheet('Biens');
        sheet.addRow(HEADERS);
        for (let index = 1; index <= count; index += 1) {
          sheet.addRow(minimalRow(index));
        }
      });
    const rows = await readBiensFile(await build(MAX_IMPORT_ROWS));
    expect(rows).toHaveLength(MAX_IMPORT_ROWS);
    expect(rows[MAX_IMPORT_ROWS - 1].ligne).toBe(MAX_IMPORT_ROWS + 1);
    await expectFailure(
      await build(MAX_IMPORT_ROWS + 1),
      'TROP_DE_LIGNES',
      /2.500/,
    );
  }, 60_000);
});
