import {
  EntityManager,
  ObjectLiteral,
  QueryDeepPartialEntity,
  Repository,
} from 'typeorm';
import { SiteScope } from '../../modules/auth/authorization/site-scope.service';
import { conflict, notFound, unprocessable } from './http';
import {
  parentChangeBlocked,
  parentMoveAssetSql,
  ParentMove,
} from './parent-change';
import { SERVICE_CYCLE_SQL } from './service-cycle';
import { UsageResource, usageCounts, usageSql } from './usage';

export async function insertId<Entity extends ObjectLiteral>(
  repository: Repository<Entity>,
  values: QueryDeepPartialEntity<Entity>,
): Promise<string> {
  const result = await repository.insert(values);
  const id = (result.identifiers[0] as { id?: string } | undefined)?.id;
  if (!id) {
    throw new Error("L'insertion n'a pas renvoyé d'identifiant.");
  }
  return id;
}

export async function assertUnused(
  manager: EntityManager,
  resource: UsageResource,
  id: string,
): Promise<void> {
  const [row] = await manager.query<Record<string, unknown>[]>(
    usageSql(resource),
    [id],
  );
  const dependances = usageCounts(resource, row ?? {});
  if (dependances.length > 0) {
    throw conflict(
      'RESSOURCE_UTILISEE',
      'Impossible de supprimer cette ressource : elle est encore utilisée.',
      { dependances },
    );
  }
}

export async function assertParentMoveAllowed(
  manager: EntityManager,
  kind: ParentMove,
  id: string,
): Promise<void> {
  const [row] = await manager.query<{ nombre: number }[]>(
    parentMoveAssetSql(kind),
    [id],
  );
  const nombre = Number(row?.nombre ?? 0);
  if (parentChangeBlocked(nombre)) {
    throw conflict(
      'PARENT_AVEC_BIENS',
      'Le rattachement ne peut pas être modifié : des biens sont rattachés à cet élément ou à ses descendants. Passez par un transfert.',
      { nombre },
    );
  }
}

export async function assertNoServiceCycle(
  manager: EntityManager,
  serviceId: string,
  parentId: string,
): Promise<void> {
  const [row] = await manager.query<{ cycle: boolean }[]>(SERVICE_CYCLE_SQL, [
    parentId,
    serviceId,
  ]);
  if (row?.cycle) {
    throw conflict(
      'CYCLE_SERVICE',
      'Ce rattachement créerait un cycle dans la hiérarchie des services.',
    );
  }
}

/** Visible, non-deleted site. Out of scope and missing sites both answer 404. */
export async function assertVisibleSite(
  manager: EntityManager,
  scope: SiteScope,
  siteId: string,
): Promise<void> {
  const params: unknown[] = [siteId];
  let scopeSql = '';
  if (!scope.tous) {
    params.push(scope.siteIds);
    scopeSql = 'AND id = ANY($2::uuid[])';
  }
  const [row] = await manager.query<{ id: string }[]>(
    `SELECT id FROM sites WHERE id = $1 AND deleted_at IS NULL ${scopeSql}`,
    params,
  );
  if (!row) {
    throw notFound('Site introuvable.');
  }
}

export async function assertActiveParent(
  manager: EntityManager,
  table: 'sites' | 'localisations' | 'zones' | 'famille_biens' | 'services',
  id: string,
  missingMessage: string,
): Promise<void> {
  const [row] = await manager.query<{ id: string }[]>(
    `SELECT id FROM ${table} WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );
  if (!row) {
    throw unprocessable(missingMessage, { champ: 'parent' });
  }
}

export async function assertParentNotDeleted(
  manager: EntityManager,
  table: 'sites' | 'localisations' | 'zones' | 'famille_biens' | 'services',
  id: string | null,
): Promise<void> {
  if (!id) {
    return;
  }
  const [row] = await manager.query<{ id: string }[]>(
    `SELECT id FROM ${table} WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );
  if (!row) {
    throw conflict(
      'PARENT_SUPPRIME',
      'La restauration est impossible : l’élément parent est supprimé.',
    );
  }
}
