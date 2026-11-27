import { Logger } from '@nestjs/common';
import { adminEnvSchema } from '../../config/env.validation';
import dataSource from '../data-source';
import { runSeed, SeedError } from './seed';

/** `npm run seed`: loads the same `.env` as the TypeORM CLI (DOTENV_PATH to override). */
async function main(): Promise<void> {
  const logger = new Logger('Seed');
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

  await dataSource.initialize();
  try {
    const report = await runSeed(dataSource, {
      adminEmail: value.ADMIN_EMAIL || undefined,
      adminPassword: value.ADMIN_INITIAL_PASSWORD || undefined,
    });
    logger.log({ msg: 'Seed terminé', ...report });
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  const message =
    error instanceof SeedError
      ? error.message
      : 'Échec du seed (voir le détail ci-dessus).';
  new Logger('Seed').error(message);
  if (!(error instanceof SeedError)) {
    new Logger('Seed').error(
      error instanceof Error ? (error.stack ?? error.message) : String(error),
    );
  }
  process.exitCode = 1;
});
