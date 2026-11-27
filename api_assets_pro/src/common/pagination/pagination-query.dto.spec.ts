import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from '../validation/validation-exception.factory';
import { PaginationQueryDto } from './pagination-query.dto';

describe('PaginationQueryDto', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: validationExceptionFactory,
  });

  function transform(
    query: Record<string, unknown>,
  ): Promise<PaginationQueryDto> {
    return pipe.transform(query, {
      type: 'query',
      metatype: PaginationQueryDto,
    }) as Promise<PaginationQueryDto>;
  }

  async function validationDetails(
    query: Record<string, unknown>,
  ): Promise<{ champ: string; messages: string[] }[]> {
    try {
      await transform(query);
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const response = (error as BadRequestException).getResponse() as {
        details: { champ: string; messages: string[] }[];
      };
      return response.details;
    }
    throw new Error('La validation aurait dû échouer.');
  }

  it('applique les valeurs par défaut', async () => {
    const dto = await transform({});
    expect(dto).toBeInstanceOf(PaginationQueryDto);
    expect(dto.page).toBe(1);
    expect(dto.limit).toBe(20);
  });

  it('convertit les paramètres de requête textuels en nombres', async () => {
    const dto = await transform({ page: '3', limit: '50', sort: 'nom:desc' });
    expect(dto.page).toBe(3);
    expect(dto.limit).toBe(50);
    expect(dto.sort).toBe('nom:desc');
  });

  it('supprime les espaces autour de la recherche', async () => {
    const dto = await transform({ search: '  ordinateur  ' });
    expect(dto.search).toBe('ordinateur');
  });

  it('refuse une limite supérieure à 100 avec un message français', async () => {
    const details = await validationDetails({ limit: '101' });
    expect(details).toEqual([
      {
        champ: 'limit',
        messages: ['Le champ « limit » doit être inférieur ou égal à 100.'],
      },
    ]);
  });

  it('refuse une page nulle ou non entière', async () => {
    const details = await validationDetails({ page: '0' });
    expect(details[0].champ).toBe('page');
    expect(details[0].messages).toContain(
      'Le champ « page » doit être supérieur ou égal à 1.',
    );

    const notInteger = await validationDetails({ page: 'abc' });
    expect(notInteger[0].messages).toContain(
      'Le champ « page » doit être un nombre entier.',
    );
  });

  it('refuse un format de tri invalide avec le message personnalisé', async () => {
    const details = await validationDetails({ sort: 'nom;drop table' });
    expect(details).toEqual([
      {
        champ: 'sort',
        messages: [
          'Le paramètre « sort » doit avoir le format champ:asc ou champ:desc.',
        ],
      },
    ]);
  });

  it('refuse une recherche trop longue', async () => {
    const details = await validationDetails({ search: 'x'.repeat(101) });
    expect(details[0].messages).toEqual([
      'Le champ « search » ne doit pas dépasser 100 caractère(s).',
    ]);
  });

  it('refuse les paramètres inconnus', async () => {
    const details = await validationDetails({ admin: 'true' });
    expect(details).toEqual([
      {
        champ: 'admin',
        messages: ["La propriété « admin » n'est pas autorisée."],
      },
    ]);
  });
});
