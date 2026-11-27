import { BadRequestException } from '@nestjs/common';
import { SelectQueryBuilder } from 'typeorm';
import {
  buildPaginationMeta,
  getOffset,
  normalizePageRequest,
  paginate,
  paginateQuery,
  parseSort,
} from './pagination.util';

const SORTABLE = { code: 'bien.codeBien', designation: 'bien.designation' };

describe('pagination.util', () => {
  describe('normalizePageRequest', () => {
    it('applique les valeurs par défaut', () => {
      expect(normalizePageRequest({})).toEqual({ page: 1, limit: 20 });
    });

    it('borne la limite à 100', () => {
      expect(normalizePageRequest({ page: 2, limit: 500 })).toEqual({
        page: 2,
        limit: 100,
      });
    });

    it('remplace les valeurs nulles, négatives ou non entières', () => {
      expect(normalizePageRequest({ page: 0, limit: -5 })).toEqual({
        page: 1,
        limit: 20,
      });
      expect(normalizePageRequest({ page: 1.5, limit: Number.NaN })).toEqual({
        page: 1,
        limit: 20,
      });
    });
  });

  describe('getOffset', () => {
    it('calcule le décalage à partir de la page et de la limite', () => {
      expect(getOffset({ page: 1, limit: 20 })).toBe(0);
      expect(getOffset({ page: 3, limit: 25 })).toBe(50);
    });
  });

  describe('buildPaginationMeta', () => {
    it('calcule le nombre total de pages', () => {
      expect(buildPaginationMeta(41, { page: 1, limit: 20 })).toEqual({
        total: 41,
        page: 1,
        limit: 20,
        totalPages: 3,
      });
    });

    it('renvoie 0 page lorsque la liste est vide', () => {
      expect(buildPaginationMeta(0, { page: 1, limit: 20 }).totalPages).toBe(0);
    });

    it('renvoie une page exacte lorsque le total est un multiple de la limite', () => {
      expect(buildPaginationMeta(40, { page: 2, limit: 20 }).totalPages).toBe(
        2,
      );
    });
  });

  describe('paginate', () => {
    it('produit la forme { data, meta }', () => {
      expect(paginate(['a', 'b'], 12, { page: 2, limit: 2 })).toEqual({
        data: ['a', 'b'],
        meta: { total: 12, page: 2, limit: 2, totalPages: 6 },
      });
    });
  });

  describe('parseSort', () => {
    it('renvoie le tri par défaut si aucun tri n’est demandé', () => {
      const defaultSort = [
        { column: 'bien.codeBien', direction: 'ASC' as const },
      ];
      expect(parseSort(undefined, SORTABLE, defaultSort)).toBe(defaultSort);
      expect(parseSort('  ', SORTABLE, defaultSort)).toBe(defaultSort);
    });

    it('convertit plusieurs critères en clauses de tri', () => {
      expect(parseSort('designation:desc, code', SORTABLE)).toEqual([
        { column: 'bien.designation', direction: 'DESC' },
        { column: 'bien.codeBien', direction: 'ASC' },
      ]);
    });

    it('accepte le sens de tri en majuscules', () => {
      expect(parseSort('code:DESC', SORTABLE)).toEqual([
        { column: 'bien.codeBien', direction: 'DESC' },
      ]);
    });

    it('refuse un champ non autorisé en listant les champs autorisés', () => {
      expect.assertions(3);
      try {
        parseSort('motDePasseHash:asc', SORTABLE);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
        const response = (error as BadRequestException).getResponse() as {
          message: string;
          details: unknown;
        };
        expect(response.message).toBe(
          "Le tri sur le champ « motDePasseHash » n'est pas autorisé.",
        );
        expect(response.details).toEqual({
          champsAutorises: ['code', 'designation'],
        });
      }
    });

    it('refuse les clés héritées du prototype', () => {
      expect(() => parseSort('constructor:asc', SORTABLE)).toThrow(
        BadRequestException,
      );
    });

    it('refuse un sens de tri invalide', () => {
      expect(() => parseSort('code:haut', SORTABLE)).toThrow(
        'Le sens de tri « haut » est invalide : utilisez « asc » ou « desc ».',
      );
    });
  });

  describe('paginateQuery', () => {
    function createQueryBuilder(rows: unknown[], total: number) {
      const qb = {
        orderBy: jest.fn(),
        addOrderBy: jest.fn(),
        skip: jest.fn(),
        take: jest.fn(),
        getManyAndCount: jest.fn().mockResolvedValue([rows, total]),
      };
      qb.orderBy.mockReturnValue(qb);
      qb.addOrderBy.mockReturnValue(qb);
      qb.skip.mockReturnValue(qb);
      qb.take.mockReturnValue(qb);
      return qb;
    }

    it('applique tri, décalage et limite puis mappe les éléments', async () => {
      const qb = createQueryBuilder(
        [{ codeBien: 'B1' }, { codeBien: 'B2' }],
        7,
      );

      const result = await paginateQuery(
        qb as unknown as SelectQueryBuilder<{ codeBien: string }>,
        { page: 2, limit: 2, sort: 'designation:desc,code:asc' },
        { sortableFields: SORTABLE, defaultSort: [] },
        (entity) => entity.codeBien,
      );

      expect(qb.orderBy).toHaveBeenCalledWith('bien.designation', 'DESC');
      expect(qb.addOrderBy).toHaveBeenCalledWith('bien.codeBien', 'ASC');
      expect(qb.skip).toHaveBeenCalledWith(2);
      expect(qb.take).toHaveBeenCalledWith(2);
      expect(result).toEqual({
        data: ['B1', 'B2'],
        meta: { total: 7, page: 2, limit: 2, totalPages: 4 },
      });
    });

    it('utilise le tri par défaut et les valeurs de pagination par défaut', async () => {
      const qb = createQueryBuilder([], 0);

      const result = await paginateQuery(
        qb as unknown as SelectQueryBuilder<{ codeBien: string }>,
        {},
        {
          sortableFields: SORTABLE,
          defaultSort: [{ column: 'bien.codeBien', direction: 'ASC' }],
        },
      );

      expect(qb.orderBy).toHaveBeenCalledWith('bien.codeBien', 'ASC');
      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(20);
      expect(result).toEqual({
        data: [],
        meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
      });
    });

    it('n’exécute pas la requête si le tri est invalide', async () => {
      const qb = createQueryBuilder([], 0);
      await expect(
        paginateQuery(
          qb as unknown as SelectQueryBuilder<{ codeBien: string }>,
          { sort: 'inconnu:asc' },
          { sortableFields: SORTABLE, defaultSort: [] },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(qb.getManyAndCount).not.toHaveBeenCalled();
    });
  });
});
