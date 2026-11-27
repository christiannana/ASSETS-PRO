import { DataSource } from 'typeorm';
import { runSeed, SeedOptions, SeedReport } from './seeds/seed';

export interface MigrateAndSeedReport {
  migrations: string[];
  seed: SeedReport;
}

/**
 * Applies pending migrations, then the idempotent seed (permissions, roles,
 * initial administrator, default settings). Replaying it does not reset an
 * existing administrator password nor settings edited through the API.
 */
export async function migrateAndSeed(
  source: DataSource,
  options: SeedOptions,
  seed: (
    source: DataSource,
    options: SeedOptions,
  ) => Promise<SeedReport> = runSeed,
): Promise<MigrateAndSeedReport> {
  if (!source.isInitialized) {
    await source.initialize();
  }
  const executed = await source.runMigrations();
  return {
    migrations: executed.map((migration) => migration.name),
    seed: await seed(source, options),
  };
}
