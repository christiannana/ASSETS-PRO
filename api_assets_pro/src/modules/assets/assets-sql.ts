import { MoneyError, parseMoney } from '../../common/assets/money';
import { unprocessable } from '../../common/referentials/http';
import { escapeLikePattern } from '../../database/sql.util';
import { SiteScope } from '../auth/authorization/site-scope.service';
import type { AssetsQueryDto } from './dto/asset.dto';

/** Aliases: b asset, c category, f family, e place, z zone, l location, s site, sv department, cb active barcode. */
export const ASSET_LIST_FROM = `
  FROM biens_immos b
  INNER JOIN categorie_biens c ON c.id = b.categorie_id
  INNER JOIN famille_biens f ON f.id = c.famille_id
  INNER JOIN emplacements e ON e.id = b.emplacement_id
  INNER JOIN zones z ON z.id = e.zone_id
  INNER JOIN localisations l ON l.id = z.localisation_id
  INNER JOIN sites s ON s.id = l.site_id
  LEFT JOIN services sv ON sv.id = b.service_id AND sv.deleted_at IS NULL
  LEFT JOIN codes_barres cb ON cb.bien_id = b.id AND cb.actif = true AND cb.deleted_at IS NULL
`;

/** Restricts to the sites of the user; an administrator is not restricted. */
export function assetScopeSql(scope: SiteScope, params: unknown[]): string {
  if (scope.tous) {
    return '';
  }
  if (scope.siteIds.length === 0) {
    return 'AND 1 = 0';
  }
  params.push([...scope.siteIds]);
  return `AND s.id = ANY($${params.length}::uuid[])`;
}

function filterMoney(value: number, label: string): string {
  try {
    return parseMoney(value, label);
  } catch (error) {
    if (error instanceof MoneyError) {
      throw unprocessable(error.message);
    }
    throw error;
  }
}

/** Filters of the asset list (shared by the list and the Excel export). */
export function pushAssetFilters(
  where: string[],
  params: unknown[],
  query: AssetsQueryDto,
): void {
  const equals: [string, unknown][] = [
    ['b.categorie_id', query.categorieId],
    ['f.id', query.familleId],
    ['f.nature', query.nature],
    ['b.fournisseur_id', query.fournisseurId],
    ['s.id', query.siteId],
    ['l.id', query.localisationId],
    ['z.id', query.zoneId],
    ['b.emplacement_id', query.emplacementId],
    ['b.service_id', query.serviceId],
    ['b.centre_cout_id', query.centreCoutId],
    ['b.etat', query.etat],
  ];
  for (const [column, value] of equals) {
    if (value !== undefined) {
      params.push(value);
      where.push(`${column} = $${params.length}`);
    }
  }
  if (query.statut?.length) {
    params.push(query.statut);
    where.push(`b.statut = ANY($${params.length}::varchar[])`);
  }
  if (query.dateAcquisitionDu) {
    params.push(query.dateAcquisitionDu);
    where.push(`b.date_acquisition >= $${params.length}`);
  }
  if (query.dateAcquisitionAu) {
    params.push(query.dateAcquisitionAu);
    where.push(`b.date_acquisition <= $${params.length}`);
  }
  if (query.valeurMin !== undefined) {
    params.push(filterMoney(query.valeurMin, 'valeurMin'));
    where.push(`b.valeur_acquisition >= $${params.length}`);
  }
  if (query.valeurMax !== undefined) {
    params.push(filterMoney(query.valeurMax, 'valeurMax'));
    where.push(`b.valeur_acquisition <= $${params.length}`);
  }
  if (query.avecCodeBarre === true) {
    where.push('cb.id IS NOT NULL');
  }
  if (query.avecCodeBarre === false) {
    where.push('cb.id IS NULL');
  }
  if (query.search) {
    params.push(`%${escapeLikePattern(query.search)}%`);
    const index = params.length;
    where.push(
      `(b.code_bien ILIKE $${index} ESCAPE '\\' OR b.designation ILIKE $${index} ESCAPE '\\'
        OR b.numero_serie ILIKE $${index} ESCAPE '\\' OR b.marque ILIKE $${index} ESCAPE '\\'
        OR b.modele ILIKE $${index} ESCAPE '\\' OR cb.valeur ILIKE $${index} ESCAPE '\\')`,
    );
  }
}
