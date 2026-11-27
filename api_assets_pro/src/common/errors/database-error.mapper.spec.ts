import { QueryFailedError } from 'typeorm';
import { extractKeyColumns, mapDatabaseError } from './database-error.mapper';

function queryFailed(driverError: Record<string, unknown>): QueryFailedError {
  return new QueryFailedError(
    'SQL',
    [],
    Object.assign(new Error('db error'), driverError),
  );
}

describe('database-error.mapper', () => {
  describe('extractKeyColumns', () => {
    it('extrait les colonnes simples et composées en camelCase', () => {
      expect(
        extractKeyColumns('Key (campagne_id, bien_id)=(a, b) already exists.'),
      ).toEqual(['campagneId', 'bienId']);
    });

    it('extrait la colonne d’un index sur expression lower()', () => {
      expect(
        extractKeyColumns(
          'Key (site_id, lower(code::text))=(x, abc) already exists.',
        ),
      ).toEqual(['siteId', 'code']);
      expect(
        extractKeyColumns('Key (lower((email)::text))=(a@b.c) already exists.'),
      ).toEqual(['email']);
    });

    it('renvoie une liste vide si le détail est absent ou inattendu', () => {
      expect(extractKeyColumns(undefined)).toEqual([]);
      expect(extractKeyColumns('Failing row contains (...)')).toEqual([]);
    });
  });

  describe('mapDatabaseError', () => {
    it.each([
      ['23502', 422],
      ['22P02', 400],
      ['22001', 422],
      ['22003', 422],
      ['22007', 400],
      ['40001', 409],
      ['40P01', 409],
      ['55P03', 409],
      ['AP001', 409],
    ])('traduit le SQLSTATE %s en HTTP %i', (code, status) => {
      expect(mapDatabaseError(queryFailed({ code }))?.statusCode).toBe(status);
    });

    it('nomme le champ obligatoire manquant', () => {
      expect(
        mapDatabaseError(queryFailed({ code: '23502', column: 'site_id' })),
      ).toEqual({
        statusCode: 422,
        message: 'Le champ « siteId » est obligatoire.',
        details: { champs: ['siteId'] },
      });
    });

    it('renvoie un message générique pour une unicité sans détail', () => {
      expect(
        mapDatabaseError(queryFailed({ code: '23505', constraint: 'uq_x' })),
      ).toEqual({
        statusCode: 409,
        message: 'Une ressource identique existe déjà.',
        details: { champs: [], contrainte: 'uq_x' },
      });
    });

    it('renvoie null pour une erreur non gérée', () => {
      expect(mapDatabaseError(queryFailed({ code: '42P01' }))).toBeNull();
      expect(mapDatabaseError(queryFailed({}))).toBeNull();
    });
  });
});
