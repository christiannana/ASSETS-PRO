import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { campaignVisibilitySql } from '../../common/campaigns/campaign-scope';
import {
  coverageRate,
  GAP_STATUSES,
} from '../../common/campaigns/campaign-rules';
import { notFound, unprocessable } from '../../common/referentials/http';
import {
  placeColumns,
  placeJoins,
  Row,
  toLabel,
  toPlace,
  toUser,
} from '../../common/sql/place-labels';
import { SiteScopeService } from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import {
  CampaignsQueryDto,
  GapsQueryDto,
  LinesQueryDto,
} from './dto/campaign.dto';
import { InventoryLineStatus } from './enums/inventory.enums';
import { CampaignAccessService } from './campaign-access.service';

const HEADER_COLUMNS = `
  c.id, c.code, c.libelle, c.description, c.statut, c.version,
  to_char(c.date_debut, 'YYYY-MM-DD') AS "dateDebut",
  to_char(c.date_fin, 'YYYY-MM-DD') AS "dateFin",
  c.date_cloture AS "dateCloture",
  c.created_at AS "createdAt", c.updated_at AS "updatedAt",
  r.id AS "responsableId", r.nom AS "responsableNom", r.prenom AS "responsablePrenom",
  cl.id AS "clotureParId", cl.nom AS "clotureParNom", cl.prenom AS "clotureParPrenom"`;

const HEADER_JOINS = `
  LEFT JOIN users r ON r.id = c.responsable_id
  LEFT JOIN users cl ON cl.id = c.cloture_par`;

const CAMPAIGN_SORT: Record<string, string> = {
  code: 'c.code',
  dateDebut: 'c.date_debut',
  dateFin: 'c.date_fin',
  statut: 'c.statut',
  createdAt: 'c.created_at',
};

const LINE_SORT: Record<string, string> = {
  statutLigne: 'l.statut_ligne',
  scanneLe: 'l.scanne_le',
  codeBien: 'COALESCE(b.code_bien, l.code_scanne)',
};

const LINE_COLUMNS = `
  l.id, l.code_scanne AS "codeScanne", l.etat_constate AS "etatConstate",
  l.statut_ligne AS "statutLigne", l.scanne_le AS "scanneLe",
  l.ecart_valide AS "ecartValide", l.ecart_valide_le AS "ecartValideLe",
  l.ecart_applique_le AS "ecartAppliqueLe",
  l.commentaire, l.photo_document_id AS "photoDocumentId",
  b.id AS "bienId", b.code_bien AS "codeBien", b.designation, b.statut AS "bienStatut",
  su.id AS "scanneParId", su.nom AS "scanneParNom", su.prenom AS "scanneParPrenom",
  ${placeColumns('theo', 'te', 'tz', 'tl', 'ts')},
  ${placeColumns('const', 'ce', 'cz', 'cl', 'cs')}`;

const LINE_JOINS = `
  LEFT JOIN biens_immos b ON b.id = l.bien_id
  LEFT JOIN users su ON su.id = l.scanne_par
  ${placeJoins('l.emplacement_theorique_id', 'te', 'tz', 'tl', 'ts')}
  ${placeJoins('l.emplacement_constate_id', 'ce', 'cz', 'cl', 'cs')}`;

export interface ProgressSummary {
  total: number;
  traitees: number;
  tauxCouverture: number;
  surplus: number;
  parStatut: Record<InventoryLineStatus, number>;
}

/** Read side of the campaigns: every list or detail runs a constant number of queries. */
@Injectable()
export class CampaignsQueryService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
    private readonly access: CampaignAccessService,
  ) {}

  async findAll(query: CampaignsQueryDto, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [];
    const push = (value: unknown): string => {
      params.push(value);
      return `$${params.length}`;
    };
    const where = ['c.deleted_at IS NULL'];
    if (query.statut?.length) {
      where.push(`c.statut = ANY(${push(query.statut)}::varchar[])`);
    }
    if (query.responsableId) {
      where.push(`c.responsable_id = ${push(query.responsableId)}`);
    }
    if (query.siteId) {
      where.push(
        `EXISTS (SELECT 1 FROM campagnes_perimetres fp
                 WHERE fp.campagne_id = c.id AND fp.site_id = ${push(query.siteId)})`,
      );
    }
    if (query.agentId) {
      where.push(
        `EXISTS (SELECT 1 FROM campagnes_agents fa
                 WHERE fa.campagne_id = c.id AND fa.user_id = ${push(query.agentId)})`,
      );
    }
    if (query.du) {
      where.push(`c.date_debut >= ${push(query.du)}::date`);
    }
    if (query.au) {
      where.push(`c.date_debut <= ${push(query.au)}::date`);
    }
    if (query.search) {
      const p = push(`%${escapeLike(query.search)}%`);
      where.push(
        `(c.code ILIKE ${p} ESCAPE '\\' OR c.libelle ILIKE ${p} ESCAPE '\\')`,
      );
    }
    const sqlWhere = `${where.join(' AND ')} ${campaignVisibilitySql(scope, actor.userId, params)}`;

    const [field, direction] = (query.sort ?? 'dateDebut:desc').split(':');
    const column = CAMPAIGN_SORT[field];
    if (!column) {
      throw unprocessable('Ce tri n’est pas autorisé.');
    }
    const dir = direction === 'asc' ? 'ASC' : 'DESC';
    const limit = Math.min(query.limit ?? 20, 100);
    const page = query.page ?? 1;

    const [count] = await this.dataSource.query<{ total: number }[]>(
      `/* campagnes-compte */ SELECT count(*)::int AS total
       FROM campagnes_inventaire c WHERE ${sqlWhere}`,
      params,
    );
    const rows = await this.dataSource.query<Row[]>(
      `/* campagnes-liste */
       SELECT ${HEADER_COLUMNS},
              (SELECT count(*)::int FROM campagnes_inventaire_lignes x
               WHERE x.campagne_id = c.id AND x.bien_id IS NOT NULL) AS "nombreLignes",
              (SELECT count(*)::int FROM campagnes_inventaire_lignes x
               WHERE x.campagne_id = c.id AND x.bien_id IS NOT NULL
                 AND x.statut_ligne <> 'A_VERIFIER') AS "nombreTraitees"
       FROM campagnes_inventaire c ${HEADER_JOINS}
       WHERE ${sqlWhere}
       ORDER BY ${column} ${dir}, c.id ${dir}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit],
    );
    const total = count?.total ?? 0;
    return {
      data: rows.map((row) => {
        const lignes = Number(row.nombreLignes);
        const traitees = Number(row.nombreTraitees);
        return {
          ...toHeader(row),
          nombreLignes: lignes,
          nombreTraitees: traitees,
          tauxCouverture: coverageRate(lignes, traitees),
        };
      }),
      meta: {
        total,
        page,
        limit,
        totalPages: total ? Math.ceil(total / limit) : 0,
      },
    };
  }

  async findOne(
    id: string,
    actor: AuthenticatedUser,
    manager: EntityManager = this.dataSource.manager,
  ) {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [id];
    const [header] = await manager.query<Row[]>(
      `/* campagne-detail */
       SELECT ${HEADER_COLUMNS}
       FROM campagnes_inventaire c ${HEADER_JOINS}
       WHERE c.id = $1 AND c.deleted_at IS NULL
         ${campaignVisibilitySql(scope, actor.userId, params)}`,
      params,
    );
    if (!header) {
      throw notFound('Campagne introuvable.');
    }
    const perimetres = await manager.query<Row[]>(
      `/* campagne-perimetres */
       SELECT p.id, s.id AS "siteId", s.code AS "siteCode", s.nom AS "siteNom",
              l.id AS "localisationId", l.code AS "localisationCode", l.nom AS "localisationNom",
              z.id AS "zoneId", z.code AS "zoneCode", z.nom AS "zoneNom"
       FROM campagnes_perimetres p
       INNER JOIN sites s ON s.id = p.site_id
       LEFT JOIN localisations l ON l.id = p.localisation_id
       LEFT JOIN zones z ON z.id = p.zone_id
       WHERE p.campagne_id = $1
       ORDER BY s.code, l.code NULLS FIRST, z.code NULLS FIRST`,
      [id],
    );
    const agents = await manager.query<Row[]>(
      `/* campagne-agents */
       SELECT a.id, a.role_campagne AS "roleCampagne",
              u.id AS "userId", u.nom AS "userNom", u.prenom AS "userPrenom",
              z.id AS "zoneId", z.code AS "zoneCode", z.nom AS "zoneNom"
       FROM campagnes_agents a
       INNER JOIN users u ON u.id = a.user_id
       LEFT JOIN zones z ON z.id = a.zone_id
       WHERE a.campagne_id = $1
       ORDER BY u.nom, u.prenom, z.code NULLS FIRST`,
      [id],
    );
    const documents = await this.documentRows(id, manager);
    const progress = await this.progressSummary(id, manager);
    return {
      ...toHeader(header),
      perimetres: perimetres.map((row) => ({
        id: row.id,
        site: toLabel(row, 'site'),
        localisation: toLabel(row, 'localisation'),
        zone: toLabel(row, 'zone'),
      })),
      agents: agents.map((row) => ({
        id: row.id,
        user: toUser(row, 'user'),
        zone: toLabel(row, 'zone'),
        roleCampagne: row.roleCampagne,
      })),
      documents: documents.map((document) => toDocument(document)),
      avancement: progress,
    };
  }

  async lines(id: string, query: LinesQueryDto, actor: AuthenticatedUser) {
    await this.access.requireVisible(id, actor);
    return this.pageOfLines(id, query, false);
  }

  async gaps(id: string, query: GapsQueryDto, actor: AuthenticatedUser) {
    await this.access.requireVisible(id, actor);
    const page = await this.pageOfLines(id, query, true);
    const rows = await this.dataSource.query<
      {
        statut: InventoryLineStatus;
        n: number;
        valides: number;
        appliques: number;
      }[]
    >(
      `/* campagne-ecarts-resume */
       SELECT l.statut_ligne AS statut, count(*)::int AS n,
              count(*) FILTER (WHERE l.ecart_valide)::int AS valides,
              count(*) FILTER (WHERE l.ecart_applique_le IS NOT NULL)::int AS appliques
       FROM campagnes_inventaire_lignes l
       WHERE l.campagne_id = $1 AND l.statut_ligne = ANY($2::varchar[])
       GROUP BY l.statut_ligne`,
      [id, [...GAP_STATUSES]],
    );
    const parType: Record<string, number> = {};
    for (const status of GAP_STATUSES) {
      parType[status] = rows.find((row) => row.statut === status)?.n ?? 0;
    }
    return {
      ...page,
      resume: {
        parType,
        total: rows.reduce((sum, row) => sum + row.n, 0),
        valides: rows.reduce((sum, row) => sum + row.valides, 0),
        appliques: rows.reduce((sum, row) => sum + row.appliques, 0),
      },
    };
  }

  /** Number of lines of a campaign, all of them or only the gaps (visibility checked by the caller). */
  async countLines(id: string, gapsOnly: boolean): Promise<number> {
    const params: unknown[] = [id];
    let gapFilter = '';
    if (gapsOnly) {
      params.push([...GAP_STATUSES]);
      gapFilter = 'AND l.statut_ligne = ANY($2::varchar[])';
    }
    const [row] = await this.dataSource.query<{ total: number }[]>(
      `/* campagne-lignes-compte-export */ SELECT count(*)::int AS total
       FROM campagnes_inventaire_lignes l
       WHERE l.campagne_id = $1 ${gapFilter}`,
      params,
    );
    return row?.total ?? 0;
  }

  /**
   * Next batch of lines ordered by id (keyset), for the Excel report. The caller has already
   * checked the visibility of the campaign.
   */
  async linesAfter(
    id: string,
    options: { gapsOnly: boolean; after: string | null; limit: number },
  ) {
    const params: unknown[] = [id];
    let filter = '';
    if (options.gapsOnly) {
      params.push([...GAP_STATUSES]);
      filter += ` AND l.statut_ligne = ANY($${params.length}::varchar[])`;
    }
    if (options.after !== null) {
      params.push(options.after);
      filter += ` AND l.id > $${params.length}`;
    }
    params.push(options.limit);
    const rows = await this.dataSource.query<Row[]>(
      `/* campagne-lignes-export */
       SELECT ${LINE_COLUMNS}
       FROM campagnes_inventaire_lignes l ${LINE_JOINS}
       WHERE l.campagne_id = $1 ${filter}
       ORDER BY l.id
       LIMIT $${params.length}`,
      params,
    );
    return rows.map((row) => toLine(row));
  }

  /** One line of a campaign, as listed (the caller has checked the visibility). */
  async findLine(
    campaignId: string,
    lineId: string,
    manager: EntityManager = this.dataSource.manager,
  ) {
    const [row] = await manager.query<Row[]>(
      `/* campagne-ligne */
       SELECT ${LINE_COLUMNS}
       FROM campagnes_inventaire_lignes l ${LINE_JOINS}
       WHERE l.campagne_id = $1 AND l.id = $2`,
      [campaignId, lineId],
    );
    if (!row) {
      throw notFound('Ligne introuvable.');
    }
    return toLine(row);
  }

  async progress(id: string, actor: AuthenticatedUser) {
    await this.access.requireVisible(id, actor);
    const summary = await this.progressSummary(id);
    const byZone = await this.dataSource.query<Row[]>(
      `/* campagne-avancement-zones */
       SELECT z.id AS "zoneId", z.code AS "zoneCode", z.nom AS "zoneNom",
              count(*)::int AS total,
              count(*) FILTER (WHERE l.statut_ligne <> 'A_VERIFIER')::int AS traitees
       FROM campagnes_inventaire_lignes l
       LEFT JOIN emplacements te ON te.id = l.emplacement_theorique_id
       LEFT JOIN zones z ON z.id = te.zone_id
       WHERE l.campagne_id = $1 AND l.bien_id IS NOT NULL
       GROUP BY z.id, z.code, z.nom
       ORDER BY z.code NULLS LAST`,
      [id],
    );
    const byAgent = await this.dataSource.query<Row[]>(
      `/* campagne-avancement-agents */
       SELECT u.id AS "agentId", u.nom AS "agentNom", u.prenom AS "agentPrenom",
              count(l.id)::int AS scans, max(l.scanne_le) AS "dernierScan"
       FROM users u
       LEFT JOIN campagnes_inventaire_lignes l
         ON l.campagne_id = $1 AND l.scanne_par = u.id
       WHERE u.id IN (
         SELECT a.user_id FROM campagnes_agents a WHERE a.campagne_id = $1
         UNION
         SELECT x.scanne_par FROM campagnes_inventaire_lignes x
         WHERE x.campagne_id = $1 AND x.scanne_par IS NOT NULL
       )
       GROUP BY u.id, u.nom, u.prenom
       ORDER BY u.nom, u.prenom`,
      [id],
    );
    return {
      ...summary,
      parZone: byZone.map((row) => ({
        zone: toLabel(row, 'zone'),
        total: Number(row.total),
        traitees: Number(row.traitees),
        tauxCouverture: coverageRate(Number(row.total), Number(row.traitees)),
      })),
      parAgent: byAgent.map((row) => ({
        agent: toUser(row, 'agent'),
        scans: Number(row.scans),
        dernierScan: row.dernierScan ?? null,
      })),
    };
  }

  async listDocuments(id: string, actor: AuthenticatedUser) {
    await this.access.requireVisible(id, actor);
    const rows = await this.documentRows(id);
    return { data: rows.map((document) => toDocument(document)) };
  }

  /** Counts per status and the coverage rate, in one aggregate query. */
  async progressSummary(
    id: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<ProgressSummary> {
    const rows = await manager.query<
      { statut: InventoryLineStatus; n: number; avecBien: number }[]
    >(
      `/* campagne-avancement */
       SELECT l.statut_ligne AS statut, count(*)::int AS n,
              count(*) FILTER (WHERE l.bien_id IS NOT NULL)::int AS "avecBien"
       FROM campagnes_inventaire_lignes l
       WHERE l.campagne_id = $1
       GROUP BY l.statut_ligne`,
      [id],
    );
    const parStatut = Object.fromEntries(
      Object.values(InventoryLineStatus).map((status) => [
        status,
        rows.find((row) => row.statut === status)?.n ?? 0,
      ]),
    ) as Record<InventoryLineStatus, number>;
    const total = rows.reduce((sum, row) => sum + row.avecBien, 0);
    const traitees = rows
      .filter((row) => row.statut !== InventoryLineStatus.A_VERIFIER)
      .reduce((sum, row) => sum + row.avecBien, 0);
    return {
      total,
      traitees,
      tauxCouverture: coverageRate(total, traitees),
      surplus: parStatut[InventoryLineStatus.SURPLUS],
      parStatut,
    };
  }

  private async pageOfLines(
    id: string,
    query: LinesQueryDto,
    gapsOnly: boolean,
  ) {
    const params: unknown[] = [id];
    const push = (value: unknown): string => {
      params.push(value);
      return `$${params.length}`;
    };
    const where = ['l.campagne_id = $1'];
    if (gapsOnly) {
      where.push(`l.statut_ligne = ANY(${push([...GAP_STATUSES])}::varchar[])`);
    }
    if (query.statut?.length) {
      where.push(`l.statut_ligne = ANY(${push(query.statut)}::varchar[])`);
    }
    if (query.zoneId) {
      where.push(`COALESCE(te.zone_id, ce.zone_id) = ${push(query.zoneId)}`);
    }
    if (query.agentId) {
      where.push(`l.scanne_par = ${push(query.agentId)}`);
    }
    if (query.ecartValide !== undefined) {
      where.push(`l.ecart_valide = ${push(query.ecartValide)}`);
    }
    if (query.search) {
      const p = push(`%${escapeLike(query.search)}%`);
      where.push(
        `(b.code_bien ILIKE ${p} ESCAPE '\\' OR b.designation ILIKE ${p} ESCAPE '\\'
          OR l.code_scanne ILIKE ${p} ESCAPE '\\')`,
      );
    }
    const sqlWhere = where.join(' AND ');

    const [field, direction] = (query.sort ?? 'codeBien:asc').split(':');
    const column = LINE_SORT[field];
    if (!column) {
      throw unprocessable('Ce tri n’est pas autorisé.');
    }
    const dir = direction === 'desc' ? 'DESC' : 'ASC';
    const limit = Math.min(query.limit ?? 20, 100);
    const page = query.page ?? 1;
    const from = `FROM campagnes_inventaire_lignes l ${LINE_JOINS}`;

    const [count] = await this.dataSource.query<{ total: number }[]>(
      `/* campagne-lignes-compte */ SELECT count(*)::int AS total ${from} WHERE ${sqlWhere}`,
      params,
    );
    const rows = await this.dataSource.query<Row[]>(
      `/* campagne-lignes */
       SELECT ${LINE_COLUMNS} ${from}
       WHERE ${sqlWhere}
       ORDER BY ${column} ${dir} NULLS LAST, l.id ${dir}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit],
    );
    const total = count?.total ?? 0;
    return {
      data: rows.map((row) => toLine(row)),
      meta: {
        total,
        page,
        limit,
        totalPages: total ? Math.ceil(total / limit) : 0,
      },
    };
  }

  private documentRows(
    id: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<Row[]> {
    return manager.query<Row[]>(
      `/* campagne-documents */
       SELECT d.id, d.nom_original AS "nomOriginal", d.type_document AS "typeDocument",
              d.mime_type AS "mimeType", d.taille_octets AS "tailleOctets",
              d.description, d.created_at AS "createdAt"
       FROM documents d
       INNER JOIN campagnes_documents cd ON cd.document_id = d.id
       WHERE cd.campagne_id = $1 AND d.deleted_at IS NULL
       ORDER BY d.created_at`,
      [id],
    );
  }
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function toHeader(row: Row) {
  return {
    id: row.id,
    code: row.code,
    libelle: row.libelle,
    description: row.description ?? null,
    statut: row.statut,
    dateDebut: row.dateDebut,
    dateFin: row.dateFin,
    dateCloture: row.dateCloture ?? null,
    responsable: toUser(row, 'responsable'),
    cloturePar: toUser(row, 'cloturePar'),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    version: Number(row.version),
  };
}

function toDocument(row: Row) {
  return {
    id: row.id,
    nomOriginal: row.nomOriginal,
    typeDocument: row.typeDocument,
    mimeType: row.mimeType,
    tailleOctets: Number(row.tailleOctets),
    description: row.description ?? null,
    createdAt: row.createdAt,
  };
}

function toLine(row: Row) {
  return {
    id: row.id,
    statutLigne: row.statutLigne,
    bien: row.bienId
      ? {
          id: row.bienId,
          codeBien: row.codeBien,
          designation: row.designation,
          statut: row.bienStatut,
        }
      : null,
    codeScanne: row.codeScanne ?? null,
    emplacementTheorique: toPlace(row, 'theo'),
    emplacementConstate: toPlace(row, 'const'),
    etatConstate: row.etatConstate ?? null,
    scannePar: toUser(row, 'scannePar'),
    scanneLe: row.scanneLe ?? null,
    ecartValide: row.ecartValide === true,
    ecartValideLe: row.ecartValideLe ?? null,
    ecartAppliqueLe: row.ecartAppliqueLe ?? null,
    commentaire: row.commentaire ?? null,
    photoDocumentId: row.photoDocumentId ?? null,
  };
}
