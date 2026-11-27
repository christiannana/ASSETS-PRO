import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { moneyToNumber } from '../../common/assets/money';
import { PlanLine } from '../../common/depreciation/depreciation-engine';
import { notFound, unprocessable } from '../../common/referentials/http';
import { SiteScopeService } from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  ASSET_COLUMNS,
  buildAssetPlan,
  DepreciableAsset,
} from './depreciation-asset';
import { DepreciationParametersService } from './depreciation-parameters.service';
import {
  ASSET_PLACE_JOINS,
  DEPRECIATION_FROM,
  depreciationWhere,
  sameDepreciation,
  siteScopeSql,
  STORED_COLUMNS,
  StoredDepreciation,
} from './depreciation-sql';
import { DepreciationsQueryDto } from './dto/depreciation.dto';

const SORT_COLUMNS: Record<string, string> = {
  codeBien: 'b.code_bien',
  dotation: 'a.dotation',
  cumulAmortissements: 'a.cumul_amortissements',
  valeurNetteComptable: 'a.valeur_nette_comptable',
};

interface TotalsRow {
  nombre: number;
  dotation: string;
  cumul: string;
  vnc: string;
  parCategorie: GroupRow[];
  parCentreCout: GroupRow[];
}

interface GroupRow {
  id: string | null;
  code: string | null;
  libelle: string | null;
  nombre: number;
  dotation: string;
  cumul: string;
  vnc: string;
}

function toGroup(row: GroupRow) {
  return {
    id: row.id,
    code: row.code,
    libelle: row.libelle ?? (row.id === null ? 'Sans centre de coûts' : null),
    nombre: row.nombre,
    totalDotation: moneyToNumber(row.dotation),
    totalCumul: moneyToNumber(row.cumul),
    totalVnc: moneyToNumber(row.vnc),
  };
}

/** Read side of the depreciation: the list (2 queries) and the plan of one asset (3 queries). */
@Injectable()
export class DepreciationQueryService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
    private readonly parameters: DepreciationParametersService,
  ) {}

  async findAll(query: DepreciationsQueryDto, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    const { where, params } = depreciationWhere(query, scope);
    const push = (value: unknown): string => {
      params.push(value);
      return `$${params.length}`;
    };

    const [field, direction] = (query.sort ?? 'codeBien:asc').split(':');
    const column = SORT_COLUMNS[field];
    if (!column) {
      throw unprocessable('Ce tri n’est pas autorisé.');
    }
    const dir = direction === 'desc' ? 'DESC' : 'ASC';
    const limit = Math.min(query.limit, 100);
    const page = query.page;

    const from = DEPRECIATION_FROM;

    // Totals cover the whole filtered set, not the page.
    const [totals] = await this.dataSource.query<TotalsRow[]>(
      `/* amortissements-totaux */
       WITH filtre AS (
         SELECT a.dotation, a.cumul_amortissements AS cumul,
                a.valeur_nette_comptable AS vnc,
                c.id AS categorie_id, c.code AS categorie_code, c.libelle AS categorie_libelle,
                cc.id AS cc_id, cc.code AS cc_code, cc.libelle AS cc_libelle
         ${from}
         WHERE ${where}
       )
       SELECT (SELECT count(*)::int FROM filtre) AS nombre,
              (SELECT coalesce(sum(dotation), 0.00)::text FROM filtre) AS dotation,
              (SELECT coalesce(sum(cumul), 0.00)::text FROM filtre) AS cumul,
              (SELECT coalesce(sum(vnc), 0.00)::text FROM filtre) AS vnc,
              (SELECT coalesce(json_agg(g ORDER BY g.code), '[]'::json) FROM (
                 SELECT categorie_id AS id, categorie_code AS code, categorie_libelle AS libelle,
                        count(*)::int AS nombre, sum(dotation)::text AS dotation,
                        sum(cumul)::text AS cumul, sum(vnc)::text AS vnc
                 FROM filtre GROUP BY categorie_id, categorie_code, categorie_libelle
               ) g) AS "parCategorie",
              (SELECT coalesce(json_agg(g ORDER BY g.code NULLS LAST), '[]'::json) FROM (
                 SELECT cc_id AS id, cc_code AS code, cc_libelle AS libelle,
                        count(*)::int AS nombre, sum(dotation)::text AS dotation,
                        sum(cumul)::text AS cumul, sum(vnc)::text AS vnc
                 FROM filtre GROUP BY cc_id, cc_code, cc_libelle
               ) g) AS "parCentreCout"`,
      params,
    );

    const rows = await this.dataSource.query<Record<string, unknown>[]>(
      `/* amortissements-liste */
       SELECT a.id, a.bien_id AS "bienId", b.code_bien AS "codeBien", b.designation,
              b.devise, c.id AS "categorieId", c.libelle AS "categorieLibelle",
              s.id AS "siteId", s.nom AS "siteNom",
              cc.id AS "centreCoutId", cc.code AS "centreCoutCode",
              a.exercice,
              to_char(a.date_debut_periode, 'YYYY-MM-DD') AS "dateDebutPeriode",
              to_char(a.date_fin_periode, 'YYYY-MM-DD') AS "dateFinPeriode",
              a.base_amortissable::text AS "baseAmortissable",
              a.dotation::text AS dotation,
              a.cumul_amortissements::text AS "cumulAmortissements",
              a.valeur_nette_comptable::text AS "valeurNetteComptable",
              a.mode, a.verrouille, a.calcule_le AS "calculeLe",
              u.id AS "calculeParId", u.nom AS "calculeParNom", u.prenom AS "calculeParPrenom"
       ${from}
       LEFT JOIN users u ON u.id = a.calcule_par
       WHERE ${where}
       ORDER BY ${column} ${dir}, a.id ${dir}
       LIMIT ${push(limit)} OFFSET ${push((page - 1) * limit)}`,
      params,
    );

    const total = totals?.nombre ?? 0;
    return {
      data: rows.map((row) => ({
        id: row.id,
        bien: {
          id: row.bienId,
          codeBien: row.codeBien,
          designation: row.designation,
          devise: row.devise,
        },
        categorie: { id: row.categorieId, libelle: row.categorieLibelle },
        site: { id: row.siteId, nom: row.siteNom },
        centreCout: row.centreCoutId
          ? { id: row.centreCoutId, code: row.centreCoutCode }
          : null,
        exercice: row.exercice,
        dateDebutPeriode: row.dateDebutPeriode,
        dateFinPeriode: row.dateFinPeriode,
        baseAmortissable: moneyToNumber(row.baseAmortissable as string),
        dotation: moneyToNumber(row.dotation as string),
        cumulAmortissements: moneyToNumber(row.cumulAmortissements as string),
        valeurNetteComptable: moneyToNumber(row.valeurNetteComptable as string),
        mode: row.mode,
        verrouille: row.verrouille,
        calculeLe: row.calculeLe,
        calculePar: row.calculeParId
          ? {
              id: row.calculeParId,
              nom: row.calculeParNom,
              prenom: row.calculeParPrenom,
            }
          : null,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: total ? Math.ceil(total / limit) : 0,
      },
      totaux: {
        exercice: query.exercice,
        nombre: total,
        totalDotation: moneyToNumber(totals?.dotation ?? '0.00'),
        totalCumul: moneyToNumber(totals?.cumul ?? '0.00'),
        totalVnc: moneyToNumber(totals?.vnc ?? '0.00'),
        parCategorie: (totals?.parCategorie ?? []).map(toGroup),
        parCentreCout: (totals?.parCentreCout ?? []).map(toGroup),
      },
    };
  }

  /** Complete schedule of an asset, with what is recorded for each exercice. */
  async plan(assetId: string, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [assetId];
    const [asset] = await this.dataSource.query<
      (DepreciableAsset & { designation: string })[]
    >(
      `/* amortissement-plan-bien */
       SELECT ${ASSET_COLUMNS}, b.designation
       FROM biens_immos b ${ASSET_PLACE_JOINS}
       WHERE b.id = $1 AND b.deleted_at IS NULL ${siteScopeSql(scope, params)}`,
      params,
    );
    if (!asset) {
      throw notFound('Bien introuvable.');
    }
    const parameters = await this.parameters.load();
    const built = buildAssetPlan(asset, parameters);
    if (!built.ok) {
      throw unprocessable(
        built.code === 'NON_AMORTISSABLE'
          ? 'Ce bien n’est pas amortissable.'
          : 'Les données d’amortissement de ce bien sont incomplètes (durée ou taux, dates).',
        {
          code:
            built.code === 'NON_AMORTISSABLE'
              ? 'BIEN_NON_AMORTISSABLE'
              : 'DONNEES_INCOMPLETES',
        },
      );
    }
    const stored = await this.dataSource.query<StoredDepreciation[]>(
      `/* amortissement-plan-enregistre */
       SELECT ${STORED_COLUMNS}
       FROM amortissements_biens a
       WHERE a.bien_id = $1 AND a.deleted_at IS NULL
       ORDER BY a.exercice`,
      [assetId],
    );
    const storedByYear = new Map(stored.map((row) => [row.exercice, row]));
    const planByYear = new Map(built.plan.lines.map((l) => [l.exercice, l]));
    const years = [
      ...new Set([...planByYear.keys(), ...storedByYear.keys()]),
    ].sort((a, b) => a - b);

    return {
      bien: {
        id: asset.id,
        codeBien: asset.codeBien,
        designation: asset.designation,
      },
      mode: built.input.method,
      prorata: built.input.prorata,
      dureeMois: built.input.durationMonths,
      debutAmortissement: built.input.startDate,
      dateSortie: built.input.exitDate ?? null,
      coefficient: built.input.coefficient ?? null,
      baseAmortissable: built.plan.lines[0]
        ? moneyToNumber(built.plan.lines[0].baseAmortissable)
        : 0,
      plan: years.map((year) => {
        const line = planByYear.get(year) ?? null;
        const row = storedByYear.get(year) ?? null;
        return {
          exercice: year,
          ...this.planFields(line),
          statut: row
            ? row.verrouille
              ? 'VERROUILLE'
              : 'ENREGISTRE'
            : 'PREVISIONNEL',
          ecart: row ? !line || !sameDepreciation(row, line) : false,
          enregistre: row
            ? {
                dateDebutPeriode: row.dateDebutPeriode,
                dateFinPeriode: row.dateFinPeriode,
                dotation: moneyToNumber(row.dotation),
                cumulAmortissements: moneyToNumber(row.cumulAmortissements),
                valeurNetteComptable: moneyToNumber(row.valeurNetteComptable),
                mode: row.mode,
              }
            : null,
        };
      }),
    };
  }

  private planFields(line: PlanLine | null) {
    return {
      dateDebutPeriode: line?.dateDebutPeriode ?? null,
      dateFinPeriode: line?.dateFinPeriode ?? null,
      dotation: line ? moneyToNumber(line.dotation) : null,
      cumulAmortissements: line
        ? moneyToNumber(line.cumulAmortissements)
        : null,
      valeurNetteComptable: line
        ? moneyToNumber(line.valeurNetteComptable)
        : null,
      mode: line?.mode ?? null,
    };
  }
}
