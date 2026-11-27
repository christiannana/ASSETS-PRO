import { config as loadDotenv } from 'dotenv';
import {
  buildDatabaseConfig,
  DatabaseConfig,
} from '../src/config/configuration';
import { databaseEnvSchema } from '../src/config/env.validation';

export const TEST_ENV_FILE = '.env.test';

/** The e2e suites drop and recreate the schema: refuse to run against a non-test database. */
const TEST_DATABASE_PATTERN = /_test$/;

export function loadTestEnv(): void {
  process.env.DOTENV_PATH = TEST_ENV_FILE;
  loadDotenv({ path: TEST_ENV_FILE, quiet: true });
}

export function testDatabaseConfig(): DatabaseConfig {
  loadTestEnv();
  const { error, value } = databaseEnvSchema.validate(process.env, {
    allowUnknown: true,
    abortEarly: false,
  }) as { error?: Error; value: Record<string, unknown> };
  if (error) {
    throw new Error(
      `Configuration de la base de test invalide : ${error.message}`,
    );
  }
  const config = buildDatabaseConfig(value);
  if (!TEST_DATABASE_PATTERN.test(config.name)) {
    throw new Error(
      `Les tests e2e doivent utiliser une base dont le nom se termine par « _test » (reçu : « ${config.name} »).`,
    );
  }
  return { ...config, migrationsRun: false, logging: false };
}
