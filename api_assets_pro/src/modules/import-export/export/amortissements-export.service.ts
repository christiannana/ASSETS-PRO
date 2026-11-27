import { Injectable, StreamableFile } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SiteScopeService } from '../../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user';
import {
  DEPRECIATION_FROM,
  depreciationWhere,
  Money,
} from '../../depreciation/depreciation-sql';
import { DepreciationExportQueryDto } from '../dto/export-query.dto';
import {
  addDataRow,
  dateCell,
  exportFileName,
  moneyCell,
  StreamWorkbook,
  streamWorkbook,
  writeHeader,
} from '../xlsx/xlsx-stream';
import { assertExportable, EXPORT_BATCH } from './export-limits';

const HEADERS = [
  'exercice',
  'code_bien',
  'designation',
  'categorie',
  'categorie_libelle',
  'site',
  'centre_cout',
  'devise',
  'date_debut_periode',
  'date_fin_periode',
  'base_amortissable',
  'dotation',
  'cumul_amortissements',
  'valeur_nette_comptable',
  'mode',
  'verrouille',
  'calcule_le',
];
const WIDTHS = [
  10, 24, 34, 14, 24, 12, 14, 8, 18, 18, 18, 16, 20, 22, 14, 12, 22,
];
const MONEY = [10, 11, 12, 13];
const DATES = [8, 9];

interface Row {
  id: string;
  exercice: number;
  codeBien: string;
  designation: string;
  categorieId: string;
  categorie: string;
  categorieLibelle: string;
  site: string;
  centreCoutId: string | null;
  centreCout: string | null;
  centreCoutLibelle: string | null;
  devise: string;
  dateDebutPeriode: string;
  dateFinPeriode: string;
  baseAmortissable: string;
  dotation: string;
  cumulAmortissements: string;
  valeurNetteComptable: string;
  mode: string;
  verrouille: boolean;
  calculeLe: Date;
}

class Totals {
  count = 0;
  dotation = new Money(0);
  cumul = new Money(0);
  vnc = new Money(0);

  add(row: Row): void {
    this.count += 1;
    this.dotation = this.dotation.plus(row.dotation);
    this.cumul = this.cumul.plus(row.cumulAmortissements);
    this.vnc = this.vnc.plus(row.valeurNetteComptable);
  }
}

interface Group {
  code: string | null;
  libelle: string;
  totals: Totals;
}

@Injectable()
export class DepreciationExportService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scopes: SiteScopeService,
  ) {}

  async export(
    query: DepreciationExportQueryDto,
    actor: AuthenticatedUser,
  ): Promise<StreamableFile> {
    const scope = await this.scopes.getScope(actor.userId);
    const { where, params } = depreciationWhere(query, scope);
    const [count] = await this.dataSource.query<{ total: number }[]>(
      `/* export-amortissements-compte */ SELECT count(*)::int AS total
       ${DEPRECIATION_FROM} WHERE ${where}`,
      params,
    );
    assertExportable(count?.total ?? 0);

    return streamWorkbook(
      exportFileName(`amortissements-${query.exercice}`),
      async (workbook, aborted) => {
        const sheet = workbook.addWorksheet('Amortissements', {
          views: [{ state: 'frozen', ySplit: 1 }],
        });
        writeHeader(sheet, HEADERS, WIDTHS);
        const total = new Totals();
        const byCategory = new Map<string, Group>();
        const byCostCenter = new Map<string, Group>();
        let last: string | null = null;
        for (;;) {
          if (aborted()) {
            return;
          }
          const batchParams = [...params];
          let keyset = '';
          if (last !== null) {
            batchParams.push(last);
            keyset = `AND a.id > $${batchParams.length}`;
          }
          batchParams.push(EXPORT_BATCH);
          const rows = await this.dataSource.query<Row[]>(
            `/* export-amortissements */
             SELECT a.id, a.exercice, b.code_bien AS "codeBien", b.designation,
                    c.id AS "categorieId", c.code AS categorie,
                    c.libelle AS "categorieLibelle", s.code AS site,
                    cc.id AS "centreCoutId", cc.code AS "centreCout",
                    cc.libelle AS "centreCoutLibelle", b.devise,
                    to_char(a.date_debut_periode, 'YYYY-MM-DD') AS "dateDebutPeriode",
                    to_char(a.date_fin_periode, 'YYYY-MM-DD') AS "dateFinPeriode",
                    a.base_amortissable::text AS "baseAmortissable",
                    a.dotation::text AS dotation,
                    a.cumul_amortissements::text AS "cumulAmortissements",
                    a.valeur_nette_comptable::text AS "valeurNetteComptable",
                    a.mode, a.verrouille, a.calcule_le AS "calculeLe"
             ${DEPRECIATION_FROM}
             WHERE ${where} ${keyset}
             ORDER BY a.id
             LIMIT $${batchParams.length}`,
            batchParams,
          );
          for (const row of rows) {
            total.add(row);
            this.group(byCategory, row.categorieId, {
              code: row.categorie,
              libelle: row.categorieLibelle,
            }).totals.add(row);
            this.group(byCostCenter, row.centreCoutId ?? '', {
              code: row.centreCout,
              libelle: row.centreCoutLibelle ?? 'Sans centre de coûts',
            }).totals.add(row);
            addDataRow(
              sheet,
              [
                row.exercice,
                row.codeBien,
                row.designation,
                row.categorie,
                row.categorieLibelle,
                row.site,
                row.centreCout,
                row.devise,
                dateCell(row.dateDebutPeriode),
                dateCell(row.dateFinPeriode),
                moneyCell(row.baseAmortissable),
                moneyCell(row.dotation),
                moneyCell(row.cumulAmortissements),
                moneyCell(row.valeurNetteComptable),
                row.mode,
                row.verrouille ? 'Oui' : 'Non',
                row.calculeLe,
              ],
              { money: MONEY, date: DATES },
            );
          }
          if (rows.length < EXPORT_BATCH) {
            break;
          }
          last = rows[rows.length - 1].id;
        }
        sheet.commit();
        this.writeTotals(workbook, total, byCategory, byCostCenter);
      },
    );
  }

  private group(
    groups: Map<string, Group>,
    key: string,
    base: { code: string | null; libelle: string },
  ): Group {
    let group = groups.get(key);
    if (!group) {
      group = { ...base, totals: new Totals() };
      groups.set(key, group);
    }
    return group;
  }

  private writeTotals(
    workbook: StreamWorkbook,
    total: Totals,
    byCategory: Map<string, Group>,
    byCostCenter: Map<string, Group>,
  ): void {
    const sheet = workbook.addWorksheet('Totaux');
    writeHeader(
      sheet,
      ['regroupement', 'code', 'libelle', 'nombre', 'dotation', 'cumul', 'vnc'],
      [22, 16, 30, 10, 18, 18, 18],
    );
    const write = (
      label: string,
      code: string | null,
      libelle: string,
      totals: Totals,
    ) =>
      addDataRow(
        sheet,
        [
          label,
          code,
          libelle,
          totals.count,
          Number(totals.dotation.toFixed(2)),
          Number(totals.cumul.toFixed(2)),
          Number(totals.vnc.toFixed(2)),
        ],
        { money: [4, 5, 6] },
      );
    write('Total', null, 'Ensemble de l’export', total);
    const sorted = (groups: Map<string, Group>) =>
      [...groups.values()].sort((left, right) =>
        (left.code ?? '\uffff').localeCompare(right.code ?? '\uffff'),
      );
    for (const group of sorted(byCategory)) {
      write('Par catégorie', group.code, group.libelle, group.totals);
    }
    for (const group of sorted(byCostCenter)) {
      write('Par centre de coûts', group.code, group.libelle, group.totals);
    }
    sheet.commit();
  }
}
