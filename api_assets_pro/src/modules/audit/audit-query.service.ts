import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  SiteScope,
  SiteScopeService,
} from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { AuditQueryDto } from './dto/audit-query.dto';

const FROM = `
  FROM journal_audit_biens j
  INNER JOIN biens_immos b ON b.id = j.bien_id
  LEFT JOIN emplacements e ON e.id = b.emplacement_id
  LEFT JOIN zones z ON z.id = e.zone_id
  LEFT JOIN localisations l ON l.id = z.localisation_id
  LEFT JOIN sites s ON s.id = l.site_id
  LEFT JOIN users u ON u.id = j.user_id
`;

@Injectable()
export class AuditQueryService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scopeService: SiteScopeService,
  ) {}

  async findAll(query: AuditQueryDto, actor: AuthenticatedUser) {
    const scope = await this.scopeService.getScope(actor.userId);
    const params: unknown[] = [];
    const where = ['1 = 1'];
    const scopeClause = scopeSql(scope, params);
    if (query.bienId) {
      params.push(query.bienId);
      where.push(`j.bien_id = $${params.length}`);
    }
    if (query.userId) {
      params.push(query.userId);
      where.push(`j.user_id = $${params.length}`);
    }
    if (query.action) {
      params.push(query.action);
      where.push(`j.action = $${params.length}`);
    }
    if (query.du) {
      params.push(query.du);
      where.push(`j.created_at >= $${params.length}::date`);
    }
    if (query.au) {
      params.push(query.au);
      where.push(`j.created_at < ($${params.length}::date + interval '1 day')`);
    }
    const sqlWhere = `${where.join(' AND ')} ${scopeClause}`;
    const [count] = await this.dataSource.query<{ total: number }[]>(
      `SELECT count(*)::int AS total ${FROM} WHERE ${sqlWhere}`,
      params,
    );
    const limit = Math.min(query.limit ?? 20, 100);
    const page = query.page ?? 1;
    const pageParams = [...params, limit, (page - 1) * limit];
    const rows = await this.dataSource.query<Record<string, unknown>[]>(
      `SELECT j.id, j.bien_id AS "bienId", j.action,
              j.anciennes_valeurs AS "anciennesValeurs",
              j.nouvelles_valeurs AS "nouvellesValeurs",
              j.champs_modifies AS "champsModifies",
              j.reference_externe AS "referenceExterne",
              j.created_at AS "createdAt",
              u.id AS "userId", u.nom, u.prenom
       ${FROM}
       WHERE ${sqlWhere}
       ORDER BY j.created_at DESC
       LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams,
    );
    const total = count?.total ?? 0;
    return {
      data: rows.map((row) => ({
        id: row.id,
        bienId: row.bienId,
        action: row.action,
        anciennesValeurs: row.anciennesValeurs,
        nouvellesValeurs: row.nouvellesValeurs,
        champsModifies: row.champsModifies,
        referenceExterne: row.referenceExterne,
        createdAt: row.createdAt,
        utilisateur: row.userId
          ? { id: row.userId, nom: row.nom, prenom: row.prenom }
          : null,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: total ? Math.ceil(total / limit) : 0,
      },
    };
  }
}

function scopeSql(scope: SiteScope, params: unknown[]): string {
  if (scope.tous) {
    return '';
  }
  if (scope.siteIds.length === 0) {
    return 'AND 1 = 0';
  }
  params.push([...scope.siteIds]);
  return `AND s.id = ANY($${params.length}::uuid[])`;
}
