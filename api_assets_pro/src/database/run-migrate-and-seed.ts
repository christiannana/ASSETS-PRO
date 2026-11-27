import { Logger } from '@nestjs/common';
import { adminEnvSchema } from '../config/env.validation';
import dataSource from './data-source';
import { migrateAndSeed } from './migrate-and-seed';
import { SeedError } from './seeds/seed';

/**
 * Docker entrypoint of the `migrate` service: migrations, then the seed.
 * `npm run migration:run` stays migrations-only.
 */
async function main(): Promise<void> {
  const logger = new Logger('MigrateAndSeed');
  const { error, value } = adminEnvSchema.validate(process.env, {
    allowUnknown: true,
    abortEarly: false,
  }) as {
    error?: Error;
    value: { ADMIN_EMAIL?: string; ADMIN_INITIAL_PASSWORD?: string };
  };
  if (error) {
    throw new SeedError(`Configuration invalide : ${error.message}`);
  }

  try {
    const report = await migrateAndSeed(dataSource, {
      adminEmail: value.ADMIN_EMAIL || undefined,
      adminPassword: value.ADMIN_INITIAL_PASSWORD || undefined,
    });
    logger.log({
      msg: 'Migrations et seed terminés',
      migrations: report.migrations,
      permissionsCreees: report.seed.permissions.creees,
      rolesCrees: report.seed.roles.crees,
      administrateur: report.seed.administrateur,
      parametresCrees: report.seed.parametresCrees,
    });
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    const message =
      error instanceof SeedError
        ? error.message
        : 'Échec des migrations ou du seed.';
    new Logger('MigrateAndSeed').error(message);
    if (!(error instanceof SeedError)) {
      new Logger('MigrateAndSeed').error(
        error instanceof Error ? (error.stack ?? error.message) : String(error),
      );
    }
    process.exitCode = 1;
  });
}
