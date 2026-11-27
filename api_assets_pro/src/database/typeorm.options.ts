import { join } from 'node:path';
import { DataSourceOptions, LoggerOptions } from 'typeorm';
import { DatabaseConfig } from '../config/configuration';
import { ENTITIES } from './entities';
import { AppNamingStrategy } from './naming.strategy';
import { SafeTypeOrmLogger } from './safe-typeorm.logger';

export const MIGRATIONS_TABLE = 'migrations';

// Compiled output also contains .d.ts files, which must not be loaded as migrations.
const MIGRATION_FILE_EXTENSION = __filename.endsWith('.ts') ? 'ts' : 'js';

export function buildDataSourceOptions(
  config: DatabaseConfig,
): DataSourceOptions {
  const loggingOptions: LoggerOptions = config.logging
    ? ['query', 'error', 'warn', 'migration']
    : ['error', 'migration'];
  return {
    type: 'postgres',
    host: config.host,
    port: config.port,
    username: config.username,
    password: config.password,
    database: config.name,
    ssl: config.ssl ? { rejectUnauthorized: true } : false,
    entities: ENTITIES,
    migrations: [
      join(__dirname, 'migrations', `*.${MIGRATION_FILE_EXTENSION}`),
    ],
    migrationsTableName: MIGRATIONS_TABLE,
    migrationsTransactionMode: 'each',
    migrationsRun: config.migrationsRun,
    synchronize: false,
    dropSchema: false,
    namingStrategy: new AppNamingStrategy(),
    uuidExtension: 'pgcrypto',
    installExtensions: false,
    logging: loggingOptions,
    logger: new SafeTypeOrmLogger(loggingOptions),
    extra: {
      max: config.poolMax,
    },
  };
}
