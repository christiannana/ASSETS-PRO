import { Logger } from '@nestjs/common';
import dataSource from '../data-source';
import { DemoSeedError, runDemoSeed } from './demo-seed';

/** `npm run seed:demo` — refuses NODE_ENV=production unless `--allow-production` is passed. */
async function main(): Promise<void> {
  const logger = new Logger('SeedDemo');
  const allowProduction = process.argv.includes('--allow-production');
  await dataSource.initialize();
  try {
    const report = await runDemoSeed(dataSource, {
      nodeEnv: process.env.NODE_ENV,
      allowProduction,
    });
    logger.log({ msg: 'Jeu de démonstration terminé', ...report });
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  const logger = new Logger('SeedDemo');
  if (error instanceof DemoSeedError) {
    logger.error(error.message);
  } else {
    logger.error(
      error instanceof Error ? (error.stack ?? error.message) : String(error),
    );
  }
  process.exitCode = 1;
});
