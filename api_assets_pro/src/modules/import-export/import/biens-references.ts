import { EntityManager } from 'typeorm';
import { DepreciationMethod } from '../../../common/enums/depreciation-method.enum';
import { SiteScope } from '../../auth/authorization/site-scope.service';
import {
  CategoryRef,
  ImportReferences,
  PlaceRef,
  placeKey,
  serialKey,
} from './biens-resolver';
import { ParsedAssetRow } from './biens-row-parser';

function distinctLower(values: readonly (string | null)[]): string[] {
  return [
    ...new Set(
      values
        .filter((value): value is string => value !== null)
        .map((value) => value.toLowerCase()),
    ),
  ];
}

async function idsByCode(
  manager: EntityManager,
  table: 'services' | 'centres_couts' | 'fournisseurs',
  codes: readonly string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (codes.length === 0) {
    return map;
  }
  const rows = await manager.query<{ code: string; id: string }[]>(
    `SELECT lower(code) AS code, id FROM ${table}
     WHERE deleted_at IS NULL AND lower(code) = ANY($1::text[])`,
    [codes],
  );
  for (const row of rows) {
    map.set(row.code, row.id);
  }
  return map;
}

/**
 * Loads, with a handful of queries for the whole file (never one per row), every referential
 * the rows point to. Places outside the site scope of the importing user are not loaded,
 * so they are reported as unknown exactly like in the asset creation.
 */
export async function loadImportReferences(
  manager: EntityManager,
  rows: readonly ParsedAssetRow[],
  scope: SiteScope,
  defaultCurrency: string,
): Promise<ImportReferences> {
  const categories = new Map<string, CategoryRef>();
  const categoryCodes = distinctLower(rows.map((row) => row.categorie));
  if (categoryCodes.length > 0) {
    const found = await manager.query<
      {
        code: string;
        id: string;
        prefixe: string;
        amortissable: boolean;
        mode: DepreciationMethod;
        duree: number | null;
        taux: string | null;
      }[]
    >(
      `SELECT lower(c.code) AS code, c.id, c.prefixe_code AS prefixe, c.amortissable,
              c.mode_amortissement_defaut AS mode,
              c.duree_amortissement_defaut_mois AS duree,
              c.taux_defaut AS taux
       FROM categorie_biens c
       INNER JOIN famille_biens f ON f.id = c.famille_id AND f.deleted_at IS NULL
       WHERE c.deleted_at IS NULL AND lower(c.code) = ANY($1::text[])`,
      [categoryCodes],
    );
    for (const row of found) {
      categories.set(row.code, {
        id: row.id,
        prefixe: row.prefixe,
        amortissable: row.amortissable,
        mode: row.mode,
        duree: row.duree,
        taux: row.taux,
      });
    }
  }

  const places = new Map<string, PlaceRef>();
  const tuples = new Map<string, ParsedAssetRow>();
  for (const row of rows) {
    tuples.set(
      placeKey(row.site, row.zone, row.emplacement),
      row,
    );
  }
  if (tuples.size > 0 && (scope.tous || scope.siteIds.length > 0)) {
    const list = [...tuples.values()];
    const params: unknown[] = [
      list.map((row) => row.site.toLowerCase()),
      list.map((row) => row.zone.toLowerCase()),
      list.map((row) => row.emplacement.toLowerCase()),
    ];
    let scopeSql = '';
    if (!scope.tous) {
      params.push([...scope.siteIds]);
      scopeSql = 'AND s.id = ANY($4::uuid[])';
    }
    const found = await manager.query<
      {
        id: string;
        siteCode: string;
        sc: string;
        zc: string;
        ec: string;
      }[]
    >(
      `SELECT e.id, s.code AS "siteCode",
              lower(s.code) AS sc, lower(z.code) AS zc, lower(e.code) AS ec
       FROM unnest($1::text[], $2::text[], $3::text[]) AS t(sc, zc, ec)
       INNER JOIN sites s ON lower(s.code) = t.sc AND s.deleted_at IS NULL
       INNER JOIN zones z ON z.site_id = s.id AND lower(z.code) = t.zc
         AND z.deleted_at IS NULL
       INNER JOIN emplacements e ON e.zone_id = z.id AND lower(e.code) = t.ec
         AND e.deleted_at IS NULL
       WHERE true ${scopeSql}`,
      params,
    );
    for (const row of found) {
      places.set(placeKey(row.sc, row.zc, row.ec), {
        id: row.id,
        siteCode: row.siteCode,
      });
    }
  }

  // Sequential: the manager may be bound to a single connection (the import transaction).
  const services = await idsByCode(
    manager,
    'services',
    distinctLower(rows.map((row) => row.service)),
  );
  const centresCout = await idsByCode(
    manager,
    'centres_couts',
    distinctLower(rows.map((row) => row.centreCout)),
  );
  const fournisseurs = await idsByCode(
    manager,
    'fournisseurs',
    distinctLower(rows.map((row) => row.fournisseur)),
  );

  const existingSerials = new Set<string>();
  const serialRows = rows.filter((row) => row.numeroSerie !== null);
  if (serialRows.length > 0) {
    const found = await manager.query<{ marque: string; serie: string }[]>(
      `SELECT lower(coalesce(b.marque, '')) AS marque, lower(b.numero_serie) AS serie
       FROM unnest($1::text[], $2::text[]) AS t(marque, serie)
       INNER JOIN biens_immos b ON lower(coalesce(b.marque, '')) = t.marque
         AND lower(b.numero_serie) = t.serie
       WHERE b.deleted_at IS NULL`,
      [
        serialRows.map((row) => (row.marque ?? '').toLowerCase()),
        serialRows.map((row) => (row.numeroSerie ?? '').toLowerCase()),
      ],
    );
    for (const row of found) {
      existingSerials.add(serialKey(row.marque, row.serie));
    }
  }

  const existingCodes = new Set<string>();
  const codes = distinctLower(rows.map((row) => row.codeBien));
  if (codes.length > 0) {
    const found = await manager.query<{ code: string }[]>(
      `SELECT lower(code_bien) AS code FROM biens_immos
       WHERE deleted_at IS NULL AND lower(code_bien) = ANY($1::text[])`,
      [codes],
    );
    for (const row of found) {
      existingCodes.add(row.code);
    }
  }

  return {
    categories,
    places,
    services,
    centresCout,
    fournisseurs,
    existingSerials,
    existingCodes,
    defaultCurrency,
  };
}
