import 'reflect-metadata';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../src/database/typeorm.options';
import { testDatabaseConfig } from './test-env';

/** Creates the test database if needed and brings its schema up to date. */
export default async function globalSetup(): Promise<void> {
  process.env.E2E_STORAGE_DIR = mkdtempSync(join(tmpdir(), 'asset-pro-e2e-'));
  const config = testDatabaseConfig();

  const admin = new Client({
    host: config.host,
    port: config.port,
    user: config.username,
    password: config.password,
    database: 'postgres',
    ssl: config.ssl ? { rejectUnauthorized: true } : false,
  });
  await admin.connect();
  try {
    const existing = await admin.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [config.name],
    );
    if (existing.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${config.name.replace(/"/g, '""')}"`);
    }
  } finally {
    await admin.end();
  }

  const dataSource = new DataSource(buildDataSourceOptions(config));
  await dataSource.initialize();
  try {
    await dataSource.runMigrations({ transaction: 'each' });
  } finally {
    await dataSource.destroy();
  }
}
