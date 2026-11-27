import type { SiteScope } from '../../modules/auth/authorization/site-scope.service';

/**
 * SQL restricting `transferts_biens` (alias `alias`) to the transfers a user may see.
 *
 * A transfer is visible when at least one site it concerns is in the user's scope:
 * the site of the destination place, or the site of the source place of any line.
 * A transfer that concerns no known place is therefore visible to administrators only.
 * The site ids are appended to `params`.
 */
export function transferScopeSql(
  scope: SiteScope,
  params: unknown[],
  alias = 't',
): string {
  if (scope.tous) {
    return '';
  }
  if (scope.siteIds.length === 0) {
    return 'AND 1 = 0';
  }
  params.push([...scope.siteIds]);
  const index = `$${params.length}::uuid[]`;
  return `AND (
    EXISTS (
      SELECT 1 FROM emplacements pe
      INNER JOIN zones pz ON pz.id = pe.zone_id
      INNER JOIN localisations pl ON pl.id = pz.localisation_id
      WHERE pe.id = ${alias}.emplacement_destination_id AND pl.site_id = ANY(${index})
    )
    OR EXISTS (
      SELECT 1 FROM transferts_biens_lignes sl
      INNER JOIN emplacements se ON se.id = sl.emplacement_source_id
      INNER JOIN zones sz ON sz.id = se.zone_id
      INNER JOIN localisations sloc ON sloc.id = sz.localisation_id
      WHERE sl.transfert_id = ${alias}.id AND sloc.site_id = ANY(${index})
    )
  )`;
}
