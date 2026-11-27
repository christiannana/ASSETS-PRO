import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as ExcelJS from 'exceljs';
import { DepreciationMethod } from '../../../common/enums/depreciation-method.enum';
import { AssetCondition, AssetStatus } from '../../assets/enums/asset.enums';
import { SiteScopeService } from '../../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user';
import { BIENS_COLUMNS, BIENS_SHEET, MAX_IMPORT_ROWS } from './biens-columns';

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFD9E2F3' },
};
const REQUIRED_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFE699' },
};

interface ListBlock {
  title: string;
  headers: string[];
  rows: string[][];
}

function listFormula(values: readonly string[]): string {
  return `"${values.join(',')}"`;
}

/** Builds the downloadable import template (headers, lists of values, instructions). */
@Injectable()
export class BiensTemplateService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scopes: SiteScopeService,
  ) {}

  async build(actor: AuthenticatedUser): Promise<Buffer> {
    const blocks = await this.loadLists(actor);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Asset Pro';
    workbook.created = new Date();
    this.addBiensSheet(workbook);
    this.addListsSheet(workbook, blocks);
    this.addInstructionsSheet(workbook);
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private addBiensSheet(workbook: ExcelJS.Workbook): void {
    const sheet = workbook.addWorksheet(BIENS_SHEET, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    sheet.columns = BIENS_COLUMNS.map((column) => ({
      header: column.key,
      key: column.key,
      width: column.width,
    }));
    const header = sheet.getRow(1);
    header.font = { bold: true };
    BIENS_COLUMNS.forEach((column, index) => {
      const cell = header.getCell(index + 1);
      cell.fill = column.required ? REQUIRED_FILL : HEADER_FILL;
      cell.note = column.required
        ? `Obligatoire. ${column.description}`
        : column.description;
    });
    const lastRow = MAX_IMPORT_ROWS + 1;
    const lists: [string, readonly string[]][] = [
      ['etat', Object.values(AssetCondition)],
      ['statut', [AssetStatus.EN_STOCK, AssetStatus.EN_SERVICE]],
      ['mode_amortissement', Object.values(DepreciationMethod)],
    ];
    for (const [key, values] of lists) {
      const index = BIENS_COLUMNS.findIndex((column) => column.key === key);
      const letter = sheet.getColumn(index + 1).letter;
      // `dataValidations` exists at runtime (range validations) but is missing from the typings.
      (
        sheet as unknown as {
          dataValidations: {
            add: (range: string, validation: ExcelJS.DataValidation) => void;
          };
        }
      ).dataValidations.add(`${letter}2:${letter}${lastRow}`, {
        type: 'list',
        allowBlank: true,
        formulae: [listFormula(values)],
        showErrorMessage: true,
        errorTitle: 'Valeur invalide',
        error: `Valeurs acceptées : ${values.join(', ')}.`,
      });
    }
  }

  private addListsSheet(
    workbook: ExcelJS.Workbook,
    blocks: readonly ListBlock[],
  ): void {
    const sheet = workbook.addWorksheet('Listes');
    let column = 1;
    for (const block of blocks) {
      const title = sheet.getCell(1, column);
      title.value = block.title;
      title.font = { bold: true };
      block.headers.forEach((name, offset) => {
        const cell = sheet.getCell(2, column + offset);
        cell.value = name;
        cell.font = { bold: true };
        cell.fill = HEADER_FILL;
        sheet.getColumn(column + offset).width = Math.max(14, name.length + 4);
      });
      block.rows.forEach((values, rowOffset) => {
        values.forEach((value, offset) => {
          sheet.getCell(3 + rowOffset, column + offset).value = value;
        });
      });
      column += block.headers.length + 1;
    }
  }

  private addInstructionsSheet(workbook: ExcelJS.Workbook): void {
    const sheet = workbook.addWorksheet('Instructions');
    sheet.columns = [
      { width: 28 },
      { width: 14 },
      { width: 90 },
      { width: 30 },
    ];
    const intro = [
      'Import en masse de biens (Asset Pro)',
      `Remplissez la feuille « ${BIENS_SHEET} » : une ligne par bien, en conservant la ligne d’en-tête. Au plus ${MAX_IMPORT_ROWS.toLocaleString('fr-FR')} lignes par fichier.`,
      'Les références (catégorie, site, localisation, zone, emplacement, service, centre de coûts, fournisseur) se saisissent par leur CODE, tel que listé dans la feuille « Listes ».',
      'Le code du bien est généré automatiquement : il ne se saisit pas.',
      'Lancez d’abord une SIMULATION : aucune donnée n’est créée et le rapport signale chaque erreur (ligne, colonne, message). Puis lancez l’EXÉCUTION.',
      'Sans l’option « partiel », une seule ligne en erreur annule tout l’import. Avec « partiel », les lignes valides sont importées et les autres rapportées.',
      'Les colonnes obligatoires ont un en-tête jaune.',
    ];
    intro.forEach((text, index) => {
      const row = sheet.addRow([text]);
      if (index === 0) {
        row.font = { bold: true, size: 14 };
      }
    });
    sheet.addRow([]);
    const header = sheet.addRow([
      'Colonne',
      'Obligatoire',
      'Description',
      'Exemple',
    ]);
    header.font = { bold: true };
    header.eachCell((cell) => {
      cell.fill = HEADER_FILL;
    });
    for (const column of BIENS_COLUMNS) {
      sheet.addRow([
        column.key,
        column.required ? 'Oui' : 'Non',
        column.description,
        column.example,
      ]);
    }
  }

  private async loadLists(actor: AuthenticatedUser): Promise<ListBlock[]> {
    const scope = await this.scopes.getScope(actor.userId);
    const manager = this.dataSource.manager;
    const siteParams: unknown[] = [];
    let siteFilter = '';
    if (!scope.tous) {
      siteParams.push([...scope.siteIds]);
      siteFilter = 'AND s.id = ANY($1::uuid[])';
    }
    const [categories, sites, places, suppliers, departments, costCenters] =
      await Promise.all([
        manager.query<Record<string, string>[]>(
          `SELECT c.code, c.libelle, CASE WHEN c.amortissable THEN 'Oui' ELSE 'Non' END AS amortissable
           FROM categorie_biens c
           INNER JOIN famille_biens f ON f.id = c.famille_id AND f.deleted_at IS NULL
           WHERE c.deleted_at IS NULL ORDER BY c.code`,
        ),
        manager.query<Record<string, string>[]>(
          `SELECT s.code, s.nom FROM sites s
           WHERE s.deleted_at IS NULL ${siteFilter} ORDER BY s.code`,
          siteParams,
        ),
        manager.query<Record<string, string>[]>(
          `SELECT s.code AS site, l.code AS localisation, z.code AS zone,
                  e.code AS emplacement, e.nom
           FROM emplacements e
           INNER JOIN zones z ON z.id = e.zone_id AND z.deleted_at IS NULL
           INNER JOIN localisations l ON l.id = z.localisation_id AND l.deleted_at IS NULL
           INNER JOIN sites s ON s.id = l.site_id AND s.deleted_at IS NULL
           WHERE e.deleted_at IS NULL ${siteFilter}
           ORDER BY s.code, l.code, z.code, e.code`,
          siteParams,
        ),
        manager.query<Record<string, string>[]>(
          `SELECT code, raison_sociale FROM fournisseurs
           WHERE deleted_at IS NULL ORDER BY code`,
        ),
        manager.query<Record<string, string>[]>(
          `SELECT code, nom FROM services WHERE deleted_at IS NULL ORDER BY code`,
        ),
        manager.query<Record<string, string>[]>(
          `SELECT code, libelle FROM centres_couts
           WHERE deleted_at IS NULL ORDER BY code`,
        ),
      ]);
    const pick = (rows: Record<string, string>[], keys: string[]): string[][] =>
      rows.map((row) => keys.map((key) => row[key] ?? ''));
    return [
      {
        title: 'Catégories',
        headers: ['code', 'libellé', 'amortissable'],
        rows: pick(categories, ['code', 'libelle', 'amortissable']),
      },
      {
        title: 'Sites',
        headers: ['code', 'nom'],
        rows: pick(sites, ['code', 'nom']),
      },
      {
        title: 'Emplacements',
        headers: ['site', 'localisation', 'zone', 'emplacement', 'nom'],
        rows: pick(places, [
          'site',
          'localisation',
          'zone',
          'emplacement',
          'nom',
        ]),
      },
      {
        title: 'Fournisseurs',
        headers: ['code', 'raison sociale'],
        rows: pick(suppliers, ['code', 'raison_sociale']),
      },
      {
        title: 'Services',
        headers: ['code', 'nom'],
        rows: pick(departments, ['code', 'nom']),
      },
      {
        title: 'Centres de coûts',
        headers: ['code', 'libellé'],
        rows: pick(costCenters, ['code', 'libelle']),
      },
      {
        title: 'États',
        headers: ['etat'],
        rows: Object.values(AssetCondition).map((value) => [value]),
      },
      {
        title: 'Statuts (création)',
        headers: ['statut'],
        rows: [[AssetStatus.EN_STOCK], [AssetStatus.EN_SERVICE]],
      },
      {
        title: 'Modes d’amortissement',
        headers: ['mode'],
        rows: Object.values(DepreciationMethod).map((value) => [value]),
      },
    ];
  }
}
