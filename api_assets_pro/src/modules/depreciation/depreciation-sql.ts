import Decimal from 'decimal.js';
import { escapeLikePattern } from '../../database/sql.util';
import { SiteScope } from '../auth/authorization/site-scope.service';

/** Place chain of an asset (`b`): needed to know its site (`s`). */
export const ASSET_PLACE_JOINS = `
  INNER JOIN emplacements e ON e.id = b.emplacement_id
  INNER JOIN zones z ON z.id = e.zone_id
  INNER JOIN localisations l ON l.id = z.localisation_id
  INNER JOIN sites s ON s.id = l.site_id`;

/** Restricts to the sites of the user; an administrator is not restricted. */
export function siteScopeSql(scope: SiteScope, params: unknown[]): string {
  if (scope.tous) {
    return '';
  }
  if (scope.siteIds.length === 0) {
    return 'AND 1 = 0';
  }
  params.push([...scope.siteIds]);
  return `AND s.id = ANY($${params.length}::uuid[])`;
}

/** Rows of the stored depreciations with their asset, category, place chain and cost center. */
export const DEPRECIATION_FROM = `
      FROM amortissements_biens a
      INNER JOIN biens_immos b ON b.id = a.bien_id
      INNER JOIN categorie_biens c ON c.id = b.categorie_id
      ${ASSET_PLACE_JOINS}
      LEFT JOIN centres_couts cc ON cc.id = b.centre_cout_id`;

export interface DepreciationFilter {
  exercice: number;
  siteId?: string;
  categorieId?: string;
  centreCoutId?: string;
  bienId?: string;
  verrouille?: boolean;
  search?: string;
}

/** WHERE clause of the list and of the Excel export (same filters, same site scope). */
export function depreciationWhere(
  query: DepreciationFilter,
  scope: SiteScope,
): { where: string; params: unknown[] } {
  const params: unknown[] = [query.exercice];
  const push = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };
  let where = `a.exercice = $1 AND a.deleted_at IS NULL AND b.deleted_at IS NULL ${siteScopeSql(scope, params)}`;
  if (query.siteId) {
    where += ` AND s.id = ${push(query.siteId)}`;
  }
  if (query.categorieId) {
    where += ` AND b.categorie_id = ${push(query.categorieId)}`;
  }
  if (query.centreCoutId) {
    where += ` AND b.centre_cout_id = ${push(query.centreCoutId)}`;
  }
  if (query.bienId) {
    where += ` AND a.bien_id = ${push(query.bienId)}`;
  }
  if (query.verrouille !== undefined) {
    where += ` AND a.verrouille = ${push(query.verrouille)}`;
  }
  if (query.search) {
    const pattern = push(`%${escapeLikePattern(query.search)}%`);
    where += ` AND (b.code_bien ILIKE ${pattern} ESCAPE '\\' OR b.designation ILIKE ${pattern} ESCAPE '\\')`;
  }
  return { where, params };
}

/** Serialises calculations and locking of one exercice (like the administrator accounts lock). */
export function exerciceLockSql(exercice: number): {
  sql: string;
  params: [string];
} {
  return {
    sql: `SELECT pg_advisory_xact_lock(hashtext($1))`,
    params: [`asset-pro:amortissements:${exercice}`],
  };
}

/** Exact decimal arithmetic for the totals (amounts are `numeric(18,2)` strings). */
export const Money = Decimal.clone({
  precision: 40,
  rounding: Decimal.ROUND_HALF_UP,
});

export function sumMoney(values: readonly string[]): string {
  return values
    .reduce((total, value) => total.plus(value), new Money(0))
    .toFixed(2);
}

/** Stored depreciation entry, as read from `amortissements_biens`. */
export interface StoredDepreciation {
  id: string;
  bienId: string;
  exercice: number;
  dateDebutPeriode: string;
  dateFinPeriode: string;
  baseAmortissable: string;
  dotation: string;
  cumulAmortissements: string;
  valeurNetteComptable: string;
  mode: string;
  verrouille: boolean;
}

/** Columns selecting a stored entry with API-friendly aliases. */
export const STORED_COLUMNS = `
  a.id, a.bien_id AS "bienId", a.exercice,
  to_char(a.date_debut_periode, 'YYYY-MM-DD') AS "dateDebutPeriode",
  to_char(a.date_fin_periode, 'YYYY-MM-DD') AS "dateFinPeriode",
  a.base_amortissable::text AS "baseAmortissable",
  a.dotation::text AS "dotation",
  a.cumul_amortissements::text AS "cumulAmortissements",
  a.valeur_nette_comptable::text AS "valeurNetteComptable",
  a.mode, a.verrouille`;

export interface ComparableDepreciation {
  dateDebutPeriode: string;
  dateFinPeriode: string;
  baseAmortissable: string;
  dotation: string;
  cumulAmortissements: string;
  valeurNetteComptable: string;
  mode: string;
}

export function sameDepreciation(
  left: ComparableDepreciation,
  right: ComparableDepreciation,
): boolean {
  return (
    left.dateDebutPeriode === right.dateDebutPeriode &&
    left.dateFinPeriode === right.dateFinPeriode &&
    left.baseAmortissable === right.baseAmortissable &&
    left.dotation === right.dotation &&
    left.cumulAmortissements === right.cumulAmortissements &&
    left.valeurNetteComptable === right.valeurNetteComptable &&
    left.mode === right.mode
  );
}

/** Content of an entry as recorded in the audit journal (amounts as exact strings). */
export function auditSnapshot(
  exercice: number,
  entry: ComparableDepreciation,
): Record<string, unknown> {
  return {
    exercice,
    dateDebutPeriode: entry.dateDebutPeriode,
    dateFinPeriode: entry.dateFinPeriode,
    baseAmortissable: entry.baseAmortissable,
    dotation: entry.dotation,
    cumulAmortissements: entry.cumulAmortissements,
    valeurNetteComptable: entry.valeurNetteComptable,
    mode: entry.mode,
  };
}
