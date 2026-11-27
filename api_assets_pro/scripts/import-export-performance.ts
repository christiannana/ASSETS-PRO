import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { StreamableFile } from '@nestjs/common';
import { config as loadDotenv } from 'dotenv';
import * as ExcelJS from 'exceljs';
import { DataSource } from 'typeorm';
import { PostgresQueryRunner } from 'typeorm/driver/postgres/PostgresQueryRunner';
import { buildDatabaseConfig } from '../src/config/configuration';
import { databaseEnvSchema } from '../src/config/env.validation';
import { buildDataSourceOptions } from '../src/database/typeorm.options';
import { runSeed } from '../src/database/seeds/seed';
import { AssetsQueryDto } from '../src/modules/assets/dto/asset.dto';
import { AuditService } from '../src/modules/audit/audit.service';
import { SiteScopeService } from '../src/modules/auth/authorization/site-scope.service';
import type { AuthenticatedUser } from '../src/modules/auth/interfaces/authenticated-user';
import { DepreciationCalculationService } from '../src/modules/depreciation/depreciation-calculation.service';
import { DepreciationParametersService } from '../src/modules/depreciation/depreciation-parameters.service';
import { DepreciationExportQueryDto } from '../src/modules/import-export/dto/export-query.dto';
import { DepreciationExportService } from '../src/modules/import-export/export/amortissements-export.service';
import { BiensExportService } from '../src/modules/import-export/export/biens-export.service';
import { BIENS_COLUMNS } from '../src/modules/import-export/import/biens-columns';
import { BiensImportService } from '../src/modules/import-export/import/biens-import.service';
import { ImportJobsService } from '../src/modules/import-export/import/import-jobs.service';
import { Setting } from '../src/modules/settings/entities/setting.entity';
import { SettingsService } from '../src/modules/settings/settings.service';

const ROWS = 10_000;
const EXERCICE = 2024;

/**
 * Measures the Excel import (simulation, execution) of 10 000 rows and the exports of the
 * assets and of the depreciations. It never touches the configured database: it creates a
 * throwaway database next to it (same server, localhost only), migrates it, measures, then
 * drops it. Durations never fail the run, consistency checks do.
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
  const started = Date.now();
  await runSeed(dataSource, {
    adminEmail: 'perf@example.test',
    adminPassword: `Aa1!${randomBytes(12).toString('hex')}`,
  });
  const [user] = await dataSource.query<{ id: string }[]>(
    `SELECT id FROM users WHERE email = 'perf@example.test'`,
  );
  await prepare(dataSource);
  const file = await buildFile();

  const settings = new SettingsService(dataSource.getRepository(Setting));
  const scope = {
    getScope: () => Promise.resolve({ tous: true as const }),
  } as unknown as SiteScopeService;
  const audit = new AuditService();
  const importer = new BiensImportService(
    dataSource,
    scope,
    settings,
    audit,
    new ImportJobsService(dataSource, scope),
  );
  const actor = { userId: user?.id } as AuthenticatedUser;
  const upload = { originalname: 'perf.xlsx', buffer: file };

  const report: string[] = [
    `Base jetable : ${databaseName}`,
    `Migrations, seed et fichier de ${ROWS} lignes (${(file.length / 1024 / 1024).toFixed(2)} Mo) : ${Date.now() - started} ms`,
  ];

  const simulation = await timed(() =>
    importer.import(
      upload,
      { mode: 'SIMULATION', partiel: undefined, genererCodesBarres: undefined },
      actor,
    ),
  );
  report.push(
    `Import SIMULATION : ${line(simulation)}, statut ${simulation.value.statut}, ${simulation.value.lignesOk} lignes valides`,
  );
  if ((await count(dataSource, 'biens_immos')) !== 0) {
    throw new Error('La simulation a écrit des biens.');
  }

  const execution = await timed(() =>
    importer.import(
      upload,
      { mode: 'EXECUTION', partiel: undefined, genererCodesBarres: undefined },
      actor,
    ),
  );
  report.push(
    `Import EXECUTION : ${line(execution)}, statut ${execution.value.statut}, ${execution.value.lignesOk} lignes importées`,
  );
  const assets = await count(dataSource, 'biens_immos');
  const barcodes = await count(dataSource, 'codes_barres');
  const audits = await dataSource.query<{ n: number }[]>(
    `SELECT count(*)::int AS n FROM journal_audit_biens WHERE action = 'IMPORT'`,
  );
  report.push(
    `Après exécution : ${assets} biens, ${barcodes} codes-barres, ${audits[0]?.n ?? 0} entrées d'audit IMPORT`,
  );
  if (
    execution.value.statut !== 'TERMINE' ||
    assets !== ROWS ||
    barcodes !== ROWS ||
    audits[0]?.n !== ROWS
  ) {
    throw new Error(
      'Incohérence entre le job, les biens, les codes-barres et l’audit.',
    );
  }
  const [distinct] = await dataSource.query<{ n: number }[]>(
    `SELECT count(DISTINCT code_bien)::int AS n FROM biens_immos`,
  );
  if (distinct?.n !== ROWS) {
    throw new Error('Des codes de biens sont en double.');
  }

  const again = await timed(() =>
    importer.import(
      upload,
      { mode: 'EXECUTION', partiel: undefined, genererCodesBarres: undefined },
      actor,
    ),
  );
  report.push(
    `Réimport du même fichier : ${line(again)}, statut ${again.value.statut}, ${again.value.lignesErreur} lignes en erreur (rapport tronqué : ${String(again.value.rapportTronque)}), ${again.value.rapportErreurs.length} erreurs rapportées`,
  );
  if (
    again.value.statut !== 'ECHEC' ||
    (await count(dataSource, 'biens_immos')) !== ROWS
  ) {
    throw new Error('Le réimport aurait dû tout refuser sans rien écrire.');
  }

  // What autovacuum does on a real database after a bulk load.
  await dataSource.query('ANALYZE');
  const exporter = new BiensExportService(dataSource, scope);
  const exported = await timed(async () =>
    consume(await exporter.export(new AssetsQueryDto(), actor)),
  );
  report.push(
    `Export des biens : ${line(exported)}, ${(exported.value.bytes / 1024 / 1024).toFixed(2)} Mo`,
  );

  const parameters = new DepreciationParametersService(settings);
  const calculation = new DepreciationCalculationService(
    dataSource,
    scope,
    parameters,
    audit,
  );
  const computed = await calculation.calculate(
    { exercice: EXERCICE, simulation: false },
    actor,
  );
  const depreciationExporter = new DepreciationExportService(dataSource, scope);
  const query = Object.assign(new DepreciationExportQueryDto(), {
    exercice: EXERCICE,
  });
  const depreciations = await timed(async () =>
    consume(await depreciationExporter.export(query, actor)),
  );
  report.push(
    `Export des amortissements ${EXERCICE} (${computed.calcules} lignes) : ${line(depreciations)}, ${(depreciations.value.bytes / 1024 / 1024).toFixed(2)} Mo`,
  );
  process.stdout.write(`${report.join('\n')}\n`);
}

function line(result: {
  ms: number;
  queries: number;
  dbMs: number;
  peakMb: number;
  slowest: string;
}): string {
  return `${result.ms} ms (dont ${result.dbMs} ms en base), ${result.queries} requêtes, pic mémoire +${result.peakMb} Mo, requête la plus lente ${result.slowest}`;
}

async function count(dataSource: DataSource, table: string): Promise<number> {
  const [row] = await dataSource.query<{ n: number }[]>(
    `SELECT count(*)::int AS n FROM ${table}`,
  );
  return row?.n ?? 0;
}

async function consume(file: StreamableFile): Promise<{ bytes: number }> {
  let bytes = 0;
  for await (const chunk of file.getStream()) {
    bytes += (chunk as Buffer).length;
  }
  return { bytes };
}

/** Duration, statements sent to PostgreSQL and peak resident memory growth. */
async function timed<T>(work: () => Promise<T>): Promise<{
  value: T;
  ms: number;
  queries: number;
  dbMs: number;
  peakMb: number;
  slowest: string;
}> {
  const original = PostgresQueryRunner.prototype.query;
  let queries = 0;
  let dbMs = 0;
  let slowestMs = 0;
  let slowest = '';
  PostgresQueryRunner.prototype.query = async function (
    this: PostgresQueryRunner,
    ...args: Parameters<typeof original>
  ) {
    queries += 1;
    const started = Date.now();
    try {
      return await original.apply(this, args);
    } finally {
      const elapsed = Date.now() - started;
      dbMs += elapsed;
      if (elapsed > slowestMs) {
        slowestMs = elapsed;
        slowest = `${elapsed} ms : ${String(args[0]).replace(/\s+/g, ' ').slice(0, 70)}`;
      }
    }
  } as typeof original;
  const baseline = process.memoryUsage().rss;
  let peak = baseline;
  const sampler = setInterval(() => {
    peak = Math.max(peak, process.memoryUsage().rss);
  }, 20);
  const start = Date.now();
  try {
    const value = await work();
    peak = Math.max(peak, process.memoryUsage().rss);
    return {
      value,
      ms: Date.now() - start,
      queries,
      dbMs,
      peakMb: Math.max(0, Math.round((peak - baseline) / 1024 / 1024)),
      slowest,
    };
  } finally {
    clearInterval(sampler);
    PostgresQueryRunner.prototype.query = original;
  }
}

async function buildFile(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Biens');
  const headers = BIENS_COLUMNS.map((column) => column.key);
  sheet.addRow(headers);
  for (let index = 1; index <= ROWS; index += 1) {
    const values: Record<string, unknown> = {
      designation: `Bien import ${index}`,
      categorie: 'IPF',
      site: 'IPFS',
      localisation: 'IPFL',
      zone: 'IPFZ',
      emplacement: 'IPFE',
      date_acquisition: new Date(Date.UTC(2023, 0, 1 + (index % 300))),
      valeur_acquisition: 1000 + (index % 50) * 100,
      marque: 'PERF',
      numero_serie: `IPERF-${String(index).padStart(6, '0')}`,
    };
    sheet.addRow(headers.map((key) => values[key]));
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

async function prepare(dataSource: DataSource): Promise<void> {
  const [family] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO famille_biens (code, libelle, nature, created_at, updated_at)
     VALUES ('IPFF', 'Performance', 'AUTRE', now(), now())
     RETURNING id`,
  );
  await dataSource.query(
    `INSERT INTO categorie_biens (
       code, libelle, famille_id, prefixe_code, amortissable,
       mode_amortissement_defaut, duree_amortissement_defaut_mois, taux_defaut,
       created_at, updated_at
     ) VALUES (
       'IPF', 'Performance', $1, 'IPF', true, 'LINEAIRE', 36, 20, now(), now()
     )`,
    [family?.id],
  );
  const [site] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO sites (code, nom, actif, created_at, updated_at)
     VALUES ('IPFS', 'Performance', true, now(), now())
     RETURNING id`,
  );
  const [location] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO localisations (code, nom, type, site_id, created_at, updated_at)
     VALUES ('IPFL', 'Performance', 'BATIMENT', $1, now(), now())
     RETURNING id`,
    [site?.id],
  );
  const [zone] = await dataSource.query<{ id: string }[]>(
    `INSERT INTO zones (code, nom, localisation_id, created_at, updated_at)
     VALUES ('IPFZ', 'Performance', $1, now(), now())
     RETURNING id`,
    [location?.id],
  );
  await dataSource.query(
    `INSERT INTO emplacements (code, nom, type, zone_id, created_at, updated_at)
     VALUES ('IPFE', 'Performance', 'BUREAU', $1, now(), now())`,
    [zone?.id],
  );
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exitCode = 1;
});
