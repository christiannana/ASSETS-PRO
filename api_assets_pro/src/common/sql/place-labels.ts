export type Row = Record<string, unknown>;

/** Columns describing a place and its site / location / zone, prefixed for `toPlace`. */
export function placeColumns(
  prefix: string,
  place: string,
  zone: string,
  location: string,
  site: string,
): string {
  return `
    ${site}.id AS "${prefix}SiteId", ${site}.code AS "${prefix}SiteCode", ${site}.nom AS "${prefix}SiteNom",
    ${location}.id AS "${prefix}LocalisationId", ${location}.code AS "${prefix}LocalisationCode", ${location}.nom AS "${prefix}LocalisationNom",
    ${zone}.id AS "${prefix}ZoneId", ${zone}.code AS "${prefix}ZoneCode", ${zone}.nom AS "${prefix}ZoneNom",
    ${place}.id AS "${prefix}EmplacementId", ${place}.code AS "${prefix}EmplacementCode", ${place}.nom AS "${prefix}EmplacementNom"`;
}

/** Left joins from a place id column to its zone, location and site. */
export function placeJoins(
  placeId: string,
  place: string,
  zone: string,
  location: string,
  site: string,
): string {
  return `
    LEFT JOIN emplacements ${place} ON ${place}.id = ${placeId}
    LEFT JOIN zones ${zone} ON ${zone}.id = ${place}.zone_id
    LEFT JOIN localisations ${location} ON ${location}.id = ${zone}.localisation_id
    LEFT JOIN sites ${site} ON ${site}.id = ${location}.site_id`;
}

/** Path site → location → zone → place read from the columns of `placeColumns`. */
export function toPlace(row: Row, prefix: string) {
  if (!row[`${prefix}EmplacementId`]) {
    return null;
  }
  const part = (kind: string) => ({
    id: row[`${prefix}${kind}Id`],
    code: row[`${prefix}${kind}Code`],
    nom: row[`${prefix}${kind}Nom`],
  });
  return {
    site: part('Site'),
    localisation: part('Localisation'),
    zone: part('Zone'),
    emplacement: part('Emplacement'),
  };
}

/** `{id, nom, prenom}` read from `<prefix>Id`, `<prefix>Nom`, `<prefix>Prenom`. */
export function toUser(row: Row, prefix: string) {
  return row[`${prefix}Id`]
    ? {
        id: row[`${prefix}Id`],
        nom: row[`${prefix}Nom`],
        prenom: row[`${prefix}Prenom`],
      }
    : null;
}

/** `{id, code, nom}` read from `<prefix>Id`, `<prefix>Code`, `<prefix>Nom`. */
export function toLabel(row: Row, prefix: string) {
  return row[`${prefix}Id`]
    ? {
        id: row[`${prefix}Id`],
        code: row[`${prefix}Code`],
        nom: row[`${prefix}Nom`],
      }
    : null;
}
