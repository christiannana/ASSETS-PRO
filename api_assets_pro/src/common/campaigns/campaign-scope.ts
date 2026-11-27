import type { SiteScope } from '../../modules/auth/authorization/site-scope.service';

/**
 * SQL restricting `campagnes_inventaire` (alias `alias`) to the campaigns a user may see:
 * one of the sites of its perimeter is in the user's scope, the user is assigned to it,
 * or the user created it (a draft without perimeter would otherwise be orphaned).
 * The user id and the site ids are appended to `params`.
 */
export function campaignVisibilitySql(
  scope: SiteScope,
  userId: string,
  params: unknown[],
  alias = 'c',
): string {
  if (scope.tous) {
    return '';
  }
  params.push(userId);
  const user = `$${params.length}::uuid`;
  const assigned = `(
      ${alias}.created_by = ${user}
      OR EXISTS (
        SELECT 1 FROM campagnes_agents va
        WHERE va.campagne_id = ${alias}.id AND va.user_id = ${user}
      )
    )`;
  if (scope.siteIds.length === 0) {
    return `AND ${assigned}`;
  }
  params.push([...scope.siteIds]);
  const sites = `$${params.length}::uuid[]`;
  return `AND (
    EXISTS (
      SELECT 1 FROM campagnes_perimetres vp
      WHERE vp.campagne_id = ${alias}.id AND vp.site_id = ANY(${sites})
    )
    OR ${assigned}
  )`;
}

/**
 * Join condition « this perimeter entry contains this place »: the site, then the
 * location and the zone when the entry names them. Shared by the campaign start,
 * the progress queries and the warning raised when a transfer is executed.
 */
export function perimeterMatchSql(
  perimeter: string,
  location: string,
  zone: string,
): string {
  return `${perimeter}.site_id = ${location}.site_id
    AND (${perimeter}.localisation_id IS NULL OR ${perimeter}.localisation_id = ${location}.id)
    AND (${perimeter}.zone_id IS NULL OR ${perimeter}.zone_id = ${zone}.id)`;
}
