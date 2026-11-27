import dataSource from '../src/database/data-source';

/**
 * Inserts 20 000 assets with SQL, reports list / search / scan timings and
 * EXPLAIN plans, then deletes the rows it created. Durations never fail the run.
 */
async function main(): Promise<void> {
  await dataSource.initialize();
  const started = Date.now();
  try {
    await cleanup();
    const ids = await prepare();
    const inserted = Date.now();
    await dataSource.query(
      `INSERT INTO biens_immos (
         code_bien, designation, categorie_id, emplacement_id, etat, statut,
         numero_serie, date_acquisition, valeur_acquisition, devise,
         valeur_residuelle, mode_amortissement, duree_amortissement_mois,
         taux_amortissement, attributs_specifiques, created_at, updated_at, version
       )
       SELECT
         'PRF-PRFS-2024-' || lpad(i::text, 6, '0'),
         'Bien performance ' || i,
         $1, $2, 'BON', 'EN_STOCK',
         'PERF-' || lpad(i::text, 6, '0'),
         DATE '2024-01-15', 1000, 'XAF', 0,
         'LINEAIRE', 36, 20,
         '{}'::jsonb, now(), now(), 1
       FROM generate_series(1, 20000) AS i`,
      [ids.categoryId, ids.placeId],
    );
    await dataSource.query(
      `INSERT INTO codes_barres (bien_id, valeur, type, actif, genere_le, created_at, updated_at)
       SELECT id, code_bien, 'CODE128', true, now(), now(), now()
       FROM biens_immos
       WHERE numero_serie = 'PERF-000001'`,
    );
    const loaded = Date.now();
    const listSql = `
      SELECT b.id
      FROM biens_immos b
      INNER JOIN categorie_biens c ON c.id = b.categorie_id
      INNER JOIN emplacements e ON e.id = b.emplacement_id
      WHERE b.deleted_at IS NULL
      ORDER BY b.code_bien
      LIMIT 20`;
    const searchSql = `
      SELECT b.id
      FROM biens_immos b
      WHERE b.deleted_at IS NULL
        AND b.designation ILIKE $1 ESCAPE '\\'
      ORDER BY b.code_bien
      LIMIT 20`;
    const scanSql = `
      SELECT b.id
      FROM biens_immos b
      WHERE b.deleted_at IS NULL AND lower(b.code_bien) = lower($1)
      LIMIT 1`;
    const listMs = await time(listSql);
    const searchMs = await time(searchSql, ['%performance%']);
    const scanMs = await time(scanSql, ['PRF-PRFS-2024-000001']);
    process.stdout.write(
      [
        `Insertion de 20 000 biens : ${loaded - inserted} ms`,
        `Liste page 1 : ${listMs} ms`,
        `Recherche texte : ${searchMs} ms`,
        `Scan par code bien : ${scanMs} ms`,
        '',
        'EXPLAIN liste',
      ].join('\n') + '\n',
    );
    await printPlan(`EXPLAIN ${listSql}`);
    process.stdout.write('\nEXPLAIN recherche\n');
    await printPlan(`EXPLAIN ${searchSql}`, ['%performance%']);
    process.stdout.write('\nEXPLAIN scan\n');
    await printPlan(`EXPLAIN ${scanSql}`, ['PRF-PRFS-2024-000001']);
    process.stdout.write(`\nDurée totale : ${Date.now() - started} ms\n`);
  } finally {
    await cleanup();
    await dataSource.destroy();
  }
}

async function time(sql: string, params: unknown[] = []): Promise<number> {
  const start = Date.now();
  await dataSource.query(sql, params);
  return Date.now() - start;
}

async function printPlan(sql: string, params: unknown[] = []): Promise<void> {
  const rows = await dataSource.query<{ 'QUERY PLAN': string }[]>(sql, params);
  for (const row of rows) {
    process.stdout.write(`${row['QUERY PLAN']}\n`);
  }
}

async function prepare(): Promise<{ categoryId: string; placeId: string }> {
  const [family] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO famille_biens (code, libelle, nature, created_at, updated_at)
     VALUES ('PRFF', 'Performance', 'AUTRE', now(), now())
     RETURNING id`,
  );
  const [category] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO categorie_biens (
       code, libelle, famille_id, prefixe_code, amortissable,
       mode_amortissement_defaut, duree_amortissement_defaut_mois, taux_defaut,
       created_at, updated_at
     ) VALUES (
       'PRFC', 'Performance', $1, 'PRF', true, 'LINEAIRE', 36, 20, now(), now()
     )
     RETURNING id`,
    [family?.id],
  );
  const [site] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO sites (code, nom, actif, created_at, updated_at)
     VALUES ('PRFS', 'Performance', true, now(), now())
     RETURNING id`,
  );
  const [location] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO localisations (code, nom, type, site_id, created_at, updated_at)
     VALUES ('PRFL', 'Performance', 'BATIMENT', $1, now(), now())
     RETURNING id`,
    [site?.id],
  );
  const [zone] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO zones (code, nom, localisation_id, created_at, updated_at)
     VALUES ('PRFZ', 'Performance', $1, now(), now())
     RETURNING id`,
    [location?.id],
  );
  const [place] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO emplacements (code, nom, type, zone_id, created_at, updated_at)
     VALUES ('PRFE', 'Performance', 'BUREAU', $1, now(), now())
     RETURNING id`,
    [zone?.id],
  );
  if (!category?.id || !place?.id) {
    throw new Error('Préparation du jeu de performance impossible.');
  }
  return { categoryId: category.id, placeId: place.id };
}

async function cleanup(): Promise<void> {
  await dataSource.query(
    `DELETE FROM codes_barres
     WHERE bien_id IN (SELECT id FROM biens_immos WHERE numero_serie LIKE 'PERF-%')
        OR valeur LIKE 'PRF-PRFS-2024-%'`,
  );
  await dataSource.query(
    `DELETE FROM biens_immos WHERE numero_serie LIKE 'PERF-%'`,
  );
  await dataSource.query(
    `DELETE FROM emplacements WHERE code = 'PRFE'
     AND NOT EXISTS (SELECT 1 FROM biens_immos WHERE emplacement_id = emplacements.id)`,
  );
  await dataSource.query(
    `DELETE FROM zones WHERE code = 'PRFZ'
     AND NOT EXISTS (SELECT 1 FROM emplacements WHERE zone_id = zones.id)`,
  );
  await dataSource.query(
    `DELETE FROM localisations WHERE code = 'PRFL'
     AND NOT EXISTS (SELECT 1 FROM zones WHERE localisation_id = localisations.id)`,
  );
  await dataSource.query(
    `DELETE FROM sites WHERE code = 'PRFS'
     AND NOT EXISTS (
       SELECT 1 FROM localisations WHERE site_id = sites.id
     )`,
  );
  await dataSource.query(
    `DELETE FROM categorie_biens WHERE code = 'PRFC'
     AND NOT EXISTS (SELECT 1 FROM biens_immos WHERE categorie_id = categorie_biens.id)`,
  );
  await dataSource.query(
    `DELETE FROM famille_biens WHERE code = 'PRFF'
     AND NOT EXISTS (SELECT 1 FROM categorie_biens WHERE famille_id = famille_biens.id)`,
  );
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exitCode = 1;
});
