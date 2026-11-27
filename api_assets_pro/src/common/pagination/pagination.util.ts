import { BadRequestException } from '@nestjs/common';
import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { DEFAULT_LIMIT, DEFAULT_PAGE, MAX_LIMIT } from './pagination.constants';

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface PageRequest {
  page?: number;
  limit?: number;
}

export type SortDirection = 'ASC' | 'DESC';

export interface SortClause {
  /** Column expression in the query (e.g. `bien.dateAcquisition`). */
  column: string;
  direction: SortDirection;
}

export interface PaginateOptions {
  /** Public sort field (as sent in `?sort=`) mapped to its query expression. */
  sortableFields: Record<string, string>;
  defaultSort: SortClause[];
}

/** Clamps page/limit to the allowed range, so the helpers stay safe even without DTO validation. */
export function normalizePageRequest(request: PageRequest): {
  page: number;
  limit: number;
} {
  const page = isPositiveInteger(request.page) ? request.page : DEFAULT_PAGE;
  const limit = isPositiveInteger(request.limit)
    ? request.limit
    : DEFAULT_LIMIT;
  return { page, limit: Math.min(limit, MAX_LIMIT) };
}

function isPositiveInteger(value: number | undefined): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}

export function getOffset(request: PageRequest): number {
  const { page, limit } = normalizePageRequest(request);
  return (page - 1) * limit;
}

export function buildPaginationMeta(
  total: number,
  request: PageRequest,
): PaginationMeta {
  const { page, limit } = normalizePageRequest(request);
  return {
    total,
    page,
    limit,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

export function paginate<T>(
  data: T[],
  total: number,
  request: PageRequest,
): Paginated<T> {
  return { data, meta: buildPaginationMeta(total, request) };
}

/**
 * Converts `?sort=nom:asc,code:desc` into query sort clauses, rejecting fields
 * that are not explicitly allowed (prevents sorting on arbitrary columns).
 */
export function parseSort(
  sort: string | undefined,
  sortableFields: Record<string, string>,
  defaultSort: SortClause[] = [],
): SortClause[] {
  if (!sort || sort.trim().length === 0) {
    return defaultSort;
  }
  return sort.split(',').map((criterion) => {
    const [field, rawDirection = 'asc'] = criterion.trim().split(':');
    const column = Object.prototype.hasOwnProperty.call(sortableFields, field)
      ? sortableFields[field]
      : undefined;
    if (!column) {
      throw new BadRequestException({
        message: `Le tri sur le champ « ${field} » n'est pas autorisé.`,
        details: { champsAutorises: Object.keys(sortableFields) },
      });
    }
    const direction = rawDirection.toLowerCase();
    if (direction !== 'asc' && direction !== 'desc') {
      throw new BadRequestException(
        `Le sens de tri « ${rawDirection} » est invalide : utilisez « asc » ou « desc ».`,
      );
    }
    return { column, direction: direction === 'asc' ? 'ASC' : 'DESC' };
  });
}

/** Applies sorting and pagination to a query builder and returns the `{ data, meta }` response. */
export async function paginateQuery<
  Entity extends ObjectLiteral,
  Output = Entity,
>(
  queryBuilder: SelectQueryBuilder<Entity>,
  query: PageRequest & { sort?: string },
  options: PaginateOptions,
  mapItem?: (entity: Entity) => Output,
): Promise<Paginated<Output>> {
  const { page, limit } = normalizePageRequest(query);
  const sortClauses = parseSort(
    query.sort,
    options.sortableFields,
    options.defaultSort,
  );

  sortClauses.forEach((clause, index) => {
    if (index === 0) {
      queryBuilder.orderBy(clause.column, clause.direction);
    } else {
      queryBuilder.addOrderBy(clause.column, clause.direction);
    }
  });

  const [entities, total] = await queryBuilder
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  const data = mapItem
    ? entities.map((entity) => mapItem(entity))
    : (entities as unknown as Output[]);
  return paginate(data, total, { page, limit });
}
