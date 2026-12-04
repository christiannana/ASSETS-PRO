import 'reflect-metadata';
import { config as loadDotenv } from 'dotenv';
import { DataSource } from 'typeorm';
import { buildDatabaseConfig } from '../config/configuration';
import { databaseEnvSchema } from '../config/env.validation';
import { buildDataSourceOptions } from './typeorm.options';

loadDotenv({ path: process.env.DOTENV_PATH ?? '.env', quiet: true });

const { error, value } = databaseEnvSchema.validate(process.env, {
  allowUnknown: true,
  abortEarly: false,
}) as { error?: Error; value: Record<string, unknown> };

if (error) {
  throw new Error(
    `Configuration de la base de données invalide : ${error.message}`,
  );
}

/** DataSource used by the TypeORM CLI (migration:generate / run / revert / show). */
export default new DataSource(
  buildDataSourceOptions(buildDatabaseConfig(value)),
);

