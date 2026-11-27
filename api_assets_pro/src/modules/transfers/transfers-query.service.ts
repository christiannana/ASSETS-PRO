import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { notFound, unprocessable } from '../../common/referentials/http';
import {
  placeColumns,
  placeJoins,
  Row,
  toLabel as service,
  toPlace as place,
  toUser as user,
} from '../../common/sql/place-labels';
import { transferScopeSql } from '../../common/transfers/transfer-scope';
import { SiteScopeService } from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { TransfersQueryDto } from './dto/transfer.dto';

const HEADER_COLUMNS = `
  t.id, t.reference, t.type, t.statut, t.motif, t.version,
  t.date_demande AS "dateDemande", t.date_validation AS "dateValidation",
  t.date_execution AS "dateExecution",
  t.commentaire_validation AS "commentaireValidation",
  t.created_at AS "createdAt", t.updated_at AS "updatedAt",
  ss.id AS "serviceSourceId", ss.code AS "serviceSourceCode", ss.nom AS "serviceSourceNom",
  sd.id AS "serviceDestinationId", sd.code AS "serviceDestinationCode", sd.nom AS "serviceDestinationNom",
  dem.id AS "demandeurId", dem.nom AS "demandeurNom", dem.prenom AS "demandeurPrenom",
  val.id AS "valideurId", val.nom AS "valideurNom", val.prenom AS "valideurPrenom",
  ${placeColumns('dest', 'de', 'dz', 'dl', 'ds')}`;

const HEADER_JOINS = `
  LEFT JOIN services ss ON ss.id = t.service_source_id
  LEFT JOIN services sd ON sd.id = t.service_destination_id
  LEFT JOIN users dem ON dem.id = t.demandeur_id
  LEFT JOIN users val ON val.id = t.valideur_id
  ${placeJoins('t.emplacement_destination_id', 'de', 'dz', 'dl', 'ds')}`;

const SORT_COLUMNS: Record<string, string> = {
  reference: 't.reference',
  dateDemande: 't.date_demande',
  statut: 't.statut',
  createdAt: 't.created_at',
};

/** Read side of the transfers: paginated list and detail, both in a constant number of queries. */
@Injectable()
export class TransfersQueryService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
  ) {}

  async findAll(query: TransfersQueryDto, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [];
    const where = ['t.deleted_at IS NULL'];
    this.pushFilters(where, params, query);
    const scopeClause = transferScopeSql(scope, params);
    const sqlWhere = `${where.join(' AND ')} ${scopeClause}`;

    const [field, direction] = (query.sort ?? 'dateDemande:desc').split(':');
    const column = SORT_COLUMNS[field];
    if (!column) {
      throw unprocessable('Ce tri n’est pas autorisé.');
    }
    const dir = direction === 'asc' ? 'ASC' : 'DESC';
    const limit = Math.min(query.limit ?? 20, 100);
    const page = query.page ?? 1;

    const [count] = await this.dataSource.query<{ total: number }[]>(
      `/* transferts-compte */ SELECT count(*)::int AS total
       FROM transferts_biens t WHERE ${sqlWhere}`,
      params,
    );
    const rows = await this.dataSource.query<Row[]>(
      `/* transferts-liste */
       SELECT ${HEADER_COLUMNS},
              (SELECT count(*)::int FROM transferts_biens_lignes tl
               WHERE tl.transfert_id = t.id) AS "nombreBiens"
       FROM transferts_biens t ${HEADER_JOINS}
       WHERE ${sqlWhere}
       ORDER BY ${column} ${dir}, t.id ${dir}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit],
    );
    const total = count?.total ?? 0;
    return {
      data: rows.map((row) => toListItem(row)),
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
      `/* transfert-detail */
       SELECT ${HEADER_COLUMNS},
              rd.id AS "responsableDestinationId", rd.nom AS "responsableDestinationNom",
              rd.prenom AS "responsableDestinationPrenom"
       FROM transferts_biens t ${HEADER_JOINS}
       LEFT JOIN users rd ON rd.id = t.responsable_destination_id
       WHERE t.id = $1 AND t.deleted_at IS NULL ${transferScopeSql(scope, params)}`,
      params,
    );
    if (!header) {
      throw notFound('Transfert introuvable.');
    }
    const lines = await manager.query<Row[]>(
      `/* transfert-lignes */
       SELECT tl.id, tl.etat_au_depart AS "etatAuDepart", tl.observation,
              b.id AS "bienId", b.code_bien AS "codeBien", b.designation, b.statut AS "bienStatut",
              ssv.id AS "serviceSourceId", ssv.code AS "serviceSourceCode", ssv.nom AS "serviceSourceNom",
              usr.id AS "responsableSourceId", usr.nom AS "responsableSourceNom",
              usr.prenom AS "responsableSourcePrenom",
              ${placeColumns('src', 'se', 'sz', 'sl', 'ssi')}
       FROM transferts_biens_lignes tl
       INNER JOIN biens_immos b ON b.id = tl.bien_id
       LEFT JOIN services ssv ON ssv.id = tl.service_source_id
       LEFT JOIN users usr ON usr.id = tl.responsable_source_id
       ${placeJoins('tl.emplacement_source_id', 'se', 'sz', 'sl', 'ssi')}
       WHERE tl.transfert_id = $1
       ORDER BY b.code_bien`,
      [id],
    );
    const documents = await manager.query<Row[]>(
      `/* transfert-documents */
       SELECT d.id, d.nom_original AS "nomOriginal", d.type_document AS "typeDocument",
              d.mime_type AS "mimeType", d.taille_octets AS "tailleOctets",
              d.description, d.created_at AS "createdAt"
       FROM documents d
       INNER JOIN transferts_documents td ON td.document_id = d.id
       WHERE td.transfert_id = $1 AND d.deleted_at IS NULL
       ORDER BY d.created_at`,
      [id],
    );
    return {
      ...toListItem(header),
      commentaireValidation: header.commentaireValidation ?? null,
      responsableDestination: header.responsableDestinationId
        ? {
            id: header.responsableDestinationId,
            nom: header.responsableDestinationNom,
            prenom: header.responsableDestinationPrenom,
          }
        : null,
      createdAt: header.createdAt,
      updatedAt: header.updatedAt,
      nombreBiens: lines.length,
      lignes: lines.map((line) => toLine(line)),
      documents: documents.map((document) => ({
        id: document.id,
        nomOriginal: document.nomOriginal,
        typeDocument: document.typeDocument,
        mimeType: document.mimeType,
        tailleOctets: Number(document.tailleOctets),
        description: document.description ?? null,
        createdAt: document.createdAt,
      })),
    };
  }

  /** Documents of a transfer (the caller has already checked its visibility). */
  async listDocuments(transferId: string) {
    const rows = await this.dataSource.query<Row[]>(
      `SELECT d.id, d.nom_original AS "nomOriginal", d.type_document AS "typeDocument",
              d.mime_type AS "mimeType", d.taille_octets AS "tailleOctets",
              d.description, d.created_at AS "createdAt"
       FROM documents d
       INNER JOIN transferts_documents td ON td.document_id = d.id
       WHERE td.transfert_id = $1 AND d.deleted_at IS NULL
       ORDER BY d.created_at`,
      [transferId],
    );
    return {
      data: rows.map((document) => ({
        id: document.id,
        nomOriginal: document.nomOriginal,
        typeDocument: document.typeDocument,
        mimeType: document.mimeType,
        tailleOctets: Number(document.tailleOctets),
        description: document.description ?? null,
        createdAt: document.createdAt,
      })),
    };
  }

  private pushFilters(
    where: string[],
    params: unknown[],
    query: TransfersQueryDto,
  ): void {
    const push = (value: unknown): string => {
      params.push(value);
      return `$${params.length}`;
    };
    if (query.statut?.length) {
      where.push(`t.statut = ANY(${push(query.statut)}::varchar[])`);
    }
    if (query.type) {
      where.push(`t.type = ${push(query.type)}`);
    }
    if (query.serviceId) {
      const p = push(query.serviceId);
      where.push(
        `(t.service_source_id = ${p} OR t.service_destination_id = ${p})`,
      );
    }
    if (query.serviceSourceId) {
      where.push(`t.service_source_id = ${push(query.serviceSourceId)}`);
    }
    if (query.serviceDestinationId) {
      where.push(
        `t.service_destination_id = ${push(query.serviceDestinationId)}`,
      );
    }
    if (query.demandeurId) {
      where.push(`t.demandeur_id = ${push(query.demandeurId)}`);
    }
    if (query.siteId) {
      const p = push(query.siteId);
      where.push(`(
        EXISTS (
          SELECT 1 FROM emplacements fe
          INNER JOIN zones fz ON fz.id = fe.zone_id
          INNER JOIN localisations fl ON fl.id = fz.localisation_id
          WHERE fe.id = t.emplacement_destination_id AND fl.site_id = ${p}
        ) OR EXISTS (
          SELECT 1 FROM transferts_biens_lignes fsl
          INNER JOIN emplacements fse ON fse.id = fsl.emplacement_source_id
          INNER JOIN zones fsz ON fsz.id = fse.zone_id
          INNER JOIN localisations fsloc ON fsloc.id = fsz.localisation_id
          WHERE fsl.transfert_id = t.id AND fsloc.site_id = ${p}
        )
      )`);
    }
    if (query.bienId) {
      where.push(
        `EXISTS (SELECT 1 FROM transferts_biens_lignes fb
                 WHERE fb.transfert_id = t.id AND fb.bien_id = ${push(query.bienId)})`,
      );
    }
    if (query.du) {
      where.push(`t.date_demande >= ${push(query.du)}::date`);
    }
    if (query.au) {
      where.push(
        `t.date_demande < (${push(query.au)}::date + interval '1 day')`,
      );
    }
    if (query.search) {
      const escaped = query.search.replace(/[\\%_]/g, (char) => `\\${char}`);
      const p = push(`%${escaped}%`);
      where.push(
        `(t.reference ILIKE ${p} ESCAPE '\\' OR t.motif ILIKE ${p} ESCAPE '\\')`,
      );
    }
  }
}

function toListItem(row: Row) {
  return {
    id: row.id,
    reference: row.reference,
    type: row.type,
    statut: row.statut,
    motif: row.motif ?? null,
    nombreBiens:
      row.nombreBiens === undefined ? undefined : Number(row.nombreBiens),
    serviceSource: service(row, 'serviceSource'),
    serviceDestination: service(row, 'serviceDestination'),
    emplacementDestination: place(row, 'dest'),
    demandeur: user(row, 'demandeur'),
    valideur: user(row, 'valideur'),
    dateDemande: row.dateDemande,
    dateValidation: row.dateValidation ?? null,
    dateExecution: row.dateExecution ?? null,
    version: Number(row.version),
  };
}

function toLine(row: Row) {
  return {
    id: row.id,
    bien: {
      id: row.bienId,
      codeBien: row.codeBien,
      designation: row.designation,
      statut: row.bienStatut,
    },
    emplacementSource: place(row, 'src'),
    serviceSource: service(row, 'serviceSource'),
    responsableSource: user(row, 'responsableSource'),
    etatAuDepart: row.etatAuDepart ?? null,
    observation: row.observation ?? null,
  };
}
