import { DataSource } from 'typeorm';
import { migrateAndSeed } from './migrate-and-seed';
import { SeedReport } from './seeds/seed';

const REPORT: SeedReport = {
  permissions: { creees: 0, restaurees: 0, misesAJour: 0 },
  roles: { crees: 0, restaures: 0 },
  associationsRolePermissionAjoutees: 0,
  administrateur: 'existant',
  parametresCrees: 0,
};

function source(initialized: boolean): DataSource {
  return {
    isInitialized: initialized,
    initialize: jest.fn(function initialize(this: { isInitialized: boolean }) {
      this.isInitialized = true;
      return Promise.resolve();
    }),
    runMigrations: jest.fn(() => Promise.resolve([{ name: 'InitialSchema' }])),
  } as unknown as DataSource;
}

describe('migrateAndSeed', () => {
  it('applique les migrations puis le seed, et ouvre la connexion si besoin', async () => {
    const dataSource = source(false);
    const seed = jest.fn(() => Promise.resolve(REPORT));

    const report = await migrateAndSeed(
      dataSource,
      { adminEmail: 'a@b.c' },
      seed,
    );

    expect(dataSource.initialize).toHaveBeenCalledTimes(1);
    expect(dataSource.runMigrations).toHaveBeenCalledTimes(1);
    expect(seed).toHaveBeenCalledWith(dataSource, { adminEmail: 'a@b.c' });
    expect(report.migrations).toEqual(['InitialSchema']);
    expect(report.seed.administrateur).toBe('existant');
  });

  it('ne lance pas le seed si une migration échoue', async () => {
    const dataSource = source(true);
    (dataSource.runMigrations as jest.Mock).mockRejectedValue(new Error('sql'));
    const seed = jest.fn(() => Promise.resolve(REPORT));

    await expect(migrateAndSeed(dataSource, {}, seed)).rejects.toThrow('sql');
    expect(seed).not.toHaveBeenCalled();
  });
});
