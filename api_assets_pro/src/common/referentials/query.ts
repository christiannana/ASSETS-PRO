import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { SiteScope } from '../../modules/auth/authorization/site-scope.service';

/** Escapes `%`, `_` and `\` so a search term is matched literally. */
export function containsPattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export function applySearch<Entity extends ObjectLiteral>(
  query: SelectQueryBuilder<Entity>,
  alias: string,
  fields: readonly string[],
  search: string | undefined,
): void {
  if (!search) {
    return;
  }
  const clauses = fields.map(
    (field) => `${alias}.${field} ILIKE :search ESCAPE '\\'`,
  );
  query.andWhere(`(${clauses.join(' OR ')})`, {
    search: containsPattern(search),
  });
}

export function applyEquals<Entity extends ObjectLiteral>(
  query: SelectQueryBuilder<Entity>,
  expression: string,
  parameter: string,
  value: string | undefined,
): void {
  if (value !== undefined) {
    query.andWhere(`${expression} = :${parameter}`, { [parameter]: value });
  }
}

export function applyActif<Entity extends ObjectLiteral>(
  query: SelectQueryBuilder<Entity>,
  alias: string,
  actif: boolean | undefined,
): void {
  if (actif !== undefined) {
    query.andWhere(`${alias}.actif = :actif`, { actif });
  }
}

/**
 * Restricts a query to the caller's sites. An empty scope matches nothing,
 * so a non-administrator without `users_sites` sees an empty list.
 */
export function applySiteScope<Entity extends ObjectLiteral>(
  query: SelectQueryBuilder<Entity>,
  scope: SiteScope,
  expression: string,
): void {
  if (scope.tous) {
    return;
  }
  if (scope.siteIds.length === 0) {
    query.andWhere('1 = 0');
    return;
  }
  query.andWhere(`${expression} IN (:...scopeSiteIds)`, {
    scopeSiteIds: [...scope.siteIds],
  });
}
