export type ParentMove =
  'localisation' | 'zone' | 'emplacement' | 'categorie' | 'service';

const ASSET_SQL: Record<ParentMove, string> = {
  localisation: `
    SELECT count(*)::int AS nombre
    FROM biens_immos b
    INNER JOIN emplacements e ON e.id = b.emplacement_id
    INNER JOIN zones z ON z.id = e.zone_id
    WHERE z.localisation_id = $1 AND b.deleted_at IS NULL
  `,
  zone: `
    SELECT count(*)::int AS nombre
    FROM biens_immos b
    INNER JOIN emplacements e ON e.id = b.emplacement_id
    WHERE e.zone_id = $1 AND b.deleted_at IS NULL
  `,
  emplacement: `
    SELECT count(*)::int AS nombre
    FROM biens_immos b
    WHERE b.emplacement_id = $1 AND b.deleted_at IS NULL
  `,
  categorie: `
    SELECT count(*)::int AS nombre
    FROM biens_immos b
    WHERE b.categorie_id = $1 AND b.deleted_at IS NULL
  `,
  service: `
    WITH RECURSIVE arbre AS (
      SELECT id FROM services WHERE id = $1 AND deleted_at IS NULL
      UNION ALL
      SELECT s.id FROM services s
      INNER JOIN arbre a ON s.parent_id = a.id
      WHERE s.deleted_at IS NULL
    )
    SELECT count(*)::int AS nombre
    FROM biens_immos b
    WHERE b.deleted_at IS NULL AND b.service_id IN (SELECT id FROM arbre)
  `,
};

export function parentMoveAssetSql(kind: ParentMove): string {
  return ASSET_SQL[kind];
}

/**
 * A parent change is refused only when it would move assets that already sit
 * under the element (or under one of its descendants).
 */
export function parentChangeBlocked(assetCount: number): boolean {
  return assetCount > 0;
}
