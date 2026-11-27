import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { config as loadDotenv } from 'dotenv';
import { DataSource } from 'typeorm';
import { PostgresQueryRunner } from 'typeorm/driver/postgres/PostgresQueryRunner';
import { buildDatabaseConfig } from '../src/config/configuration';
import { databaseEnvSchema } from '../src/config/env.validation';
import { buildDataSourceOptions } from '../src/database/typeorm.options';
import { runSeed } from '../src/database/seeds/seed';
import { AuditService } from '../src/modules/audit/audit.service';
import { SiteScopeService } from '../src/modules/auth/authorization/site-scope.service';
import type { AuthenticatedUser } from '../src/modules/auth/interfaces/authenticated-user';
import { DepreciationCalculationService } from '../src/modules/depreciation/depreciation-calculation.service';
import { DepreciationParametersService } from '../src/modules/depreciation/depreciation-parameters.service';
import { DepreciationQueryService } from '../src/modules/depreciation/depreciation-query.service';
import { DepreciationsQueryDto } from '../src/modules/depreciation/dto/depreciation.dto';
import { Setting } from '../src/modules/settings/entities/setting.entity';
import { SettingsService } from '../src/modules/settings/settings.service';

const ASSET_COUNT = 10_000;
const EXERCICE = 2024;

/**
 * Measures the depreciation calculation on 10 000 assets. It never touches the
 * configured database: it creates a throwaway database next to it (same server,
 * localhost only), migrates it, measures, then drops it. Durations never fail the run.
 */
async function main(): Promise<void> {
  loadDotenv({ path: process.env.DOTENV_PATH ?? '.env', quiet: true });
  const { error, value } = databaseEnvSchema.validate(process.env, {
    allowUnknown: true,
    abortEarly: false,
  }) as { error?: Error; value: Record<string, unknown> };
  if (error) {
    throw new Error(`Configuration de la base invalide : ${error.message}`);
  }
  const base = buildDatabaseConfig(value);
  if (!['localhost', '127.0.0.1', '::1'].includes(base.host)) {
    throw new Error('Mesure refusée : serveur de base de données non local.');
  }

  const databaseName = `asset_pro_perf_${randomBytes(4).toString('hex')}`;
  const admin = new DataSource({
    type: 'postgres',
    host: base.host,
    port: base.port,
    username: base.username,
    password: base.password,
    database: 'postgres',
  });
  await admin.initialize();
  await admin.query(`CREATE DATABASE "${databaseName}"`);
  let dataSource: DataSource | undefined;
  try {
    dataSource = new DataSource({
      ...buildDataSourceOptions({
        ...base,
        name: databaseName,
        logging: false,
        migrationsRun: false,
      }),
    });
    await dataSource.initialize();
    await dataSource.runMigrations({ transaction: 'each' });
    await measure(dataSource, databaseName);
  } finally {
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
    await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    await admin.destroy();
  }
}

async function measure(
  dataSource: DataSource,
  databaseName: string,
): Promise<void> {
  const seeded = Date.now();
  await runSeed(dataSource, {
    adminEmail: 'perf@example.test',
    adminPassword: `Aa1!${randomBytes(12).toString('hex')}`,
  });
  const [user] = await dataSource.query<{ id: string }[]>(
    `SELECT id FROM users WHERE email = 'perf@example.test'`,
  );
  const placeIds = await prepare(dataSource);
  await dataSource.query(
    `INSERT INTO biens_immos (
       code_bien, designation, categorie_id, emplacement_id, etat, statut,
       numero_serie, date_acquisition, valeur_acquisition, devise,
       valeur_residuelle, mode_amortissement, duree_amortissement_mois,
       taux_amortissement, attributs_specifiques, created_at, updated_at, version
     )
     SELECT
       'DPF-DPFS-2021-' || lpad(i::text, 6, '0'),
       'Bien amortissement ' || i,
       $1, $2, 'BON', 'EN_SERVICE',
       'DPERF-' || lpad(i::text, 6, '0'),
       DATE '2021-01-01' + (i % 900),
       1000 + (i % 50) * 100, 'XAF', (i % 10) * 10,
       CASE WHEN i % 4 = 0 THEN 'DEGRESSIF' ELSE 'LINEAIRE' END,
       24 + (i % 4) * 12, 20, '{}'::jsonb, now(), now(), 1
     FROM generate_series(1, ${ASSET_COUNT}) AS i`,
    [placeIds.categoryId, placeIds.placeId],
  );
  const loaded = Date.now();

  const settings = new SettingsService(dataSource.getRepository(Setting));
  const parameters = new DepreciationParametersService(settings);
  const scope = {
    getScope: () => Promise.resolve({ tous: true as const }),
  } as unknown as SiteScopeService;
  const calculation = new DepreciationCalculationService(
    dataSource,
    scope,
    parameters,
    new AuditService(),
  );
  const reader = new DepreciationQueryService(dataSource, scope, parameters);
  const actor = { userId: user?.id } as AuthenticatedUser;

  const report: string[] = [
    `Base jetable : ${databaseName}`,
    `Migrations, seed et insertion de ${ASSET_COUNT} biens : ${loaded - seeded} ms`,
  ];

  const ping = await timed(async () => {
    for (let i = 0; i < 20; i += 1) {
      await dataSource.query('SELECT 1');
    }
  });
  report.push(
    `Latence d'une requête triviale : ${(ping.ms / 20).toFixed(1)} ms`,
  );

  const simulation = await timed(() =>
    calculation.calculate({ exercice: EXERCICE, simulation: true }, actor),
  );
  report.push(
    `Simulation ${EXERCICE} : ${simulation.ms} ms (dont ${simulation.dbMs} ms en base), ${simulation.queries} requêtes, ${simulation.value.calcules} lignes à créer, ${simulation.value.nombreIgnores} biens ignorés`,
  );
  const afterSimulation = await counts(dataSource);
  if (afterSimulation.rows !== 0 || afterSimulation.audits !== 0) {
    throw new Error('La simulation a écrit des données.');
  }

  const execution = await timed(() =>
    calculation.calculate({ exercice: EXERCICE, simulation: false }, actor),
  );
  const written = await counts(dataSource);
  report.push(
    `Exécution ${EXERCICE} : ${execution.ms} ms (dont ${execution.dbMs} ms en base), ${execution.queries} requêtes, ${execution.value.calcules} lignes écrites (${written.rows} en base), ${written.audits} entrées d'audit`,
  );
  if (
    written.rows !== execution.value.calcules ||
    written.audits !== execution.value.calcules
  ) {
    throw new Error('Incohérence entre le résultat, les lignes et l’audit.');
  }
  if (execution.value.totalDotation !== simulation.value.totalDotation) {
    throw new Error('La simulation ne prévoyait pas ce qui a été écrit.');
  }

  const again = await timed(() =>
    calculation.calculate({ exercice: EXERCICE, simulation: false }, actor),
  );
  report.push(
    `Recalcul identique : ${again.ms} ms (dont ${again.dbMs} ms en base), ${again.queries} requêtes, ${again.value.calcules} écrites, ${again.value.inchanges} inchangées`,
  );
  if (
    again.value.calcules !== 0 ||
    (await counts(dataSource)).audits !== written.audits
  ) {
    throw new Error('Le recalcul identique a écrit des données.');
  }

  const query = Object.assign(new DepreciationsQueryDto(), {
    exercice: EXERCICE,
    page: 1,
    limit: 20,
  });
  const listing = await timed(() => reader.findAll(query, actor));
  report.push(
    `Liste page 1 avec totaux : ${listing.ms} ms (dont ${listing.dbMs} ms en base), ${listing.queries} requêtes, ${listing.value.meta.total} lignes, ${listing.value.totaux.parCategorie.length} catégorie(s)`,
  );

  const [asset] = await dataSource.query<{ id: string }[]>(
    `SELECT id FROM biens_immos WHERE mode_amortissement = 'DEGRESSIF' LIMIT 1`,
  );
  const plan = await timed(() => reader.plan(asset?.id ?? '', actor));
  report.push(
    `Plan d'un bien : ${plan.ms} ms (dont ${plan.dbMs} ms en base), ${plan.queries} requêtes, ${plan.value.plan.length} exercices`,
  );

  const [duplicates] = await dataSource.query<{ n: number }[]>(
    `SELECT count(*)::int AS n FROM (
       SELECT bien_id, exercice FROM amortissements_biens
       WHERE deleted_at IS NULL GROUP BY 1, 2 HAVING count(*) > 1) d`,
  );
  report.push(`Doublons (bien, exercice) : ${duplicates?.n ?? 0}`);
  process.stdout.write(`${report.join('\n')}\n`);
}

async function counts(
  dataSource: DataSource,
): Promise<{ rows: number; audits: number }> {
  const [rows] = await dataSource.query<{ n: number }[]>(
    `SELECT count(*)::int AS n FROM amortissements_biens`,
  );
  const [audits] = await dataSource.query<{ n: number }[]>(
    `SELECT count(*)::int AS n FROM journal_audit_biens WHERE action = 'AMORTISSEMENT'`,
  );
  return { rows: rows?.n ?? 0, audits: audits?.n ?? 0 };
}

/** Duration and number of statements sent to PostgreSQL (inside or outside a transaction). */
async function timed<T>(
  work: () => Promise<T>,
): Promise<{ value: T; ms: number; queries: number; dbMs: number }> {
  const original = PostgresQueryRunner.prototype.query;
  let queries = 0;
  let dbMs = 0;
  PostgresQueryRunner.prototype.query = async function (
    this: PostgresQueryRunner,
    ...args: Parameters<typeof original>
  ) {
    queries += 1;
    const started = Date.now();
    try {
      return await original.apply(this, args);
    } finally {
      dbMs += Date.now() - started;
    }
  } as typeof original;
  const start = Date.now();
  try {
    const value = await work();
    return { value, ms: Date.now() - start, queries, dbMs };
  } finally {
    PostgresQueryRunner.prototype.query = original;
  }
}

async function prepare(
  dataSource: DataSource,
): Promise<{ categoryId: string; placeId: string }> {
  const [family] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO famille_biens (code, libelle, nature, created_at, updated_at)
     VALUES ('DPFF', 'Performance', 'AUTRE', now(), now())
     RETURNING id`,
  );
  const [category] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO categorie_biens (
       code, libelle, famille_id, prefixe_code, amortissable,
       mode_amortissement_defaut, duree_amortissement_defaut_mois, taux_defaut,
       created_at, updated_at
     ) VALUES (
       'DPFC', 'Performance', $1, 'DPF', true, 'LINEAIRE', 36, 20, now(), now()
     )
     RETURNING id`,
    [family?.id],
  );
  const [site] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO sites (code, nom, actif, created_at, updated_at)
     VALUES ('DPFS', 'Performance', true, now(), now())
     RETURNING id`,
  );
  const [location] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO localisations (code, nom, type, site_id, created_at, updated_at)
     VALUES ('DPFL', 'Performance', 'BATIMENT', $1, now(), now())
     RETURNING id`,
    [site?.id],
  );
  const [zone] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO zones (code, nom, localisation_id, created_at, updated_at)
     VALUES ('DPFZ', 'Performance', $1, now(), now())
     RETURNING id`,
    [location?.id],
  );
  const [place] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO emplacements (code, nom, type, zone_id, created_at, updated_at)
     VALUES ('DPFE', 'Performance', 'BUREAU', $1, now(), now())
     RETURNING id`,
    [zone?.id],
  );
  if (!category?.id || !place?.id) {
    throw new Error('Préparation du jeu de performance impossible.');
  }
  return { categoryId: category.id, placeId: place.id };
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exitCode = 1;
});
