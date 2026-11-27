export type UsageResource =
  | 'site'
  | 'localisation'
  | 'zone'
  | 'emplacement'
  | 'famille'
  | 'categorie'
  | 'service'
  | 'centre-cout'
  | 'fournisseur';

export interface UsageCount {
  table: string;
  nombre: number;
}

interface UsageColumn {
  alias: string;
  table: string;
}

interface UsageQuery {
  sql: string;
  columns: readonly UsageColumn[];
}

const ALIVE = 'deleted_at IS NULL';

const QUERIES: Record<UsageResource, UsageQuery> = {
  site: {
    sql: `
      SELECT
        (SELECT count(*)::int FROM localisations WHERE site_id = $1 AND ${ALIVE}) AS localisations,
        (SELECT count(*)::int FROM users_sites us
           INNER JOIN users u ON u.id = us.user_id
           WHERE us.site_id = $1 AND u.deleted_at IS NULL) AS users,
        (SELECT count(*)::int FROM services WHERE site_id = $1 AND ${ALIVE}) AS services,
        (SELECT count(*)::int FROM biens_immos b
           INNER JOIN emplacements e ON e.id = b.emplacement_id
           INNER JOIN zones z ON z.id = e.zone_id
           INNER JOIN localisations l ON l.id = z.localisation_id
           WHERE l.site_id = $1 AND b.deleted_at IS NULL) AS biens_immos
    `,
    columns: [
      { alias: 'localisations', table: 'localisations' },
      { alias: 'users', table: 'users' },
      { alias: 'services', table: 'services' },
      { alias: 'biens_immos', table: 'biens_immos' },
    ],
  },
  localisation: {
    sql: `SELECT (SELECT count(*)::int FROM zones WHERE localisation_id = $1 AND ${ALIVE}) AS zones`,
    columns: [{ alias: 'zones', table: 'zones' }],
  },
  zone: {
    sql: `SELECT (SELECT count(*)::int FROM emplacements WHERE zone_id = $1 AND ${ALIVE}) AS emplacements`,
    columns: [{ alias: 'emplacements', table: 'emplacements' }],
  },
  emplacement: {
    sql: `SELECT (SELECT count(*)::int FROM biens_immos WHERE emplacement_id = $1 AND ${ALIVE}) AS biens_immos`,
    columns: [{ alias: 'biens_immos', table: 'biens_immos' }],
  },
  famille: {
    sql: `SELECT (SELECT count(*)::int FROM categorie_biens WHERE famille_id = $1 AND ${ALIVE}) AS categorie_biens`,
    columns: [{ alias: 'categorie_biens', table: 'categorie_biens' }],
  },
  categorie: {
    sql: `SELECT (SELECT count(*)::int FROM biens_immos WHERE categorie_id = $1 AND ${ALIVE}) AS biens_immos`,
    columns: [{ alias: 'biens_immos', table: 'biens_immos' }],
  },
  service: {
    sql: `
      SELECT
        (SELECT count(*)::int FROM services WHERE parent_id = $1 AND ${ALIVE}) AS services,
        (SELECT count(*)::int FROM users WHERE service_id = $1 AND ${ALIVE}) AS users,
        (SELECT count(*)::int FROM biens_immos WHERE service_id = $1 AND ${ALIVE}) AS biens_immos
    `,
    columns: [
      { alias: 'services', table: 'services' },
      { alias: 'users', table: 'users' },
      { alias: 'biens_immos', table: 'biens_immos' },
    ],
  },
  'centre-cout': {
    sql: `
      SELECT
        (SELECT count(*)::int FROM biens_immos WHERE centre_cout_id = $1 AND ${ALIVE}) AS biens_immos,
        (SELECT count(*)::int FROM services_centres_couts sc
           INNER JOIN services s ON s.id = sc.service_id
           WHERE sc.centre_cout_id = $1 AND s.deleted_at IS NULL) AS services
    `,
    columns: [
      { alias: 'biens_immos', table: 'biens_immos' },
      { alias: 'services', table: 'services' },
    ],
  },
  fournisseur: {
    sql: `SELECT (SELECT count(*)::int FROM biens_immos WHERE fournisseur_id = $1 AND ${ALIVE}) AS biens_immos`,
    columns: [{ alias: 'biens_immos', table: 'biens_immos' }],
  },
};

export function usageSql(resource: UsageResource): string {
  return QUERIES[resource].sql;
}

/** Keeps only the relations that still point at the resource. One row, no N+1. */
export function usageCounts(
  resource: UsageResource,
  row: Record<string, unknown>,
): UsageCount[] {
  return QUERIES[resource].columns.flatMap((column) => {
    const nombre = Number(row[column.alias] ?? 0);
    return nombre > 0 ? [{ table: column.table, nombre }] : [];
  });
}
