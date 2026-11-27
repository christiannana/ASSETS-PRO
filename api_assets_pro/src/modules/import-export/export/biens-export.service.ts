import { Injectable, StreamableFile } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SiteScopeService } from '../../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user';
import {
  ASSET_LIST_FROM,
  assetScopeSql,
  pushAssetFilters,
} from '../../assets/assets-sql';
import { AssetsQueryDto } from '../../assets/dto/asset.dto';
import {
  addDataRow,
  dateCell,
  exportFileName,
  moneyCell,
  streamWorkbook,
  writeHeader,
} from '../xlsx/xlsx-stream';
import { assertExportable, EXPORT_BATCH } from './export-limits';

const HEADERS = [
  'code_bien',
  'code_barre',
  'designation',
  'description',
  'categorie',
  'categorie_libelle',
  'famille',
  'nature',
  'site',
  'site_nom',
  'localisation',
  'zone',
  'emplacement',
  'emplacement_nom',
  'service',
  'centre_cout',
  'fournisseur',
  'fournisseur_raison_sociale',
  'marque',
  'modele',
  'numero_serie',
  'numero_facture',
  'numero_bon_commande',
  'etat',
  'statut',
  'date_acquisition',
  'date_mise_en_service',
  'valeur_acquisition',
  'valeur_residuelle',
  'devise',
  'mode_amortissement',
  'duree_amortissement_mois',
  'taux_amortissement',
  'coefficient_degressif',
  'garantie_fin',
  'date_sortie',
  'motif_sortie',
  'valeur_cession',
];
const WIDTHS = [
  24, 24, 34, 30, 14, 24, 20, 14, 12, 22, 14, 14, 14, 22, 12, 12, 14, 26, 16,
  18, 18, 18, 20, 14, 16, 16, 20, 18, 18, 8, 18, 14, 12, 12, 14, 14, 24, 14,
];
const MONEY = [27, 28, 37];
const DATES = [25, 26, 34, 35];

const EXTRA_JOINS = `
  LEFT JOIN centres_couts cc ON cc.id = b.centre_cout_id AND cc.deleted_at IS NULL
  LEFT JOIN fournisseurs fo ON fo.id = b.fournisseur_id AND fo.deleted_at IS NULL
`;

interface ExportRow {
  codeBien: string;
  codeBarre: string | null;
  designation: string;
  description: string | null;
  categorie: string;
  categorieLibelle: string;
  famille: string;
  nature: string;
  site: string;
  siteNom: string;
  localisation: string;
  zone: string;
  emplacement: string;
  emplacementNom: string;
  service: string | null;
  centreCout: string | null;
  fournisseur: string | null;
  fournisseurRaisonSociale: string | null;
  marque: string | null;
  modele: string | null;
  numeroSerie: string | null;
  numeroFacture: string | null;
  numeroBonCommande: string | null;
  etat: string;
  statut: string;
  dateAcquisition: string;
  dateMiseEnService: string | null;
  valeurAcquisition: string;
  valeurResiduelle: string;
  devise: string;
  modeAmortissement: string;
  dureeAmortissementMois: number | null;
  tauxAmortissement: string | null;
  coefficientDegressif: string | null;
  garantieFin: string | null;
  dateSortie: string | null;
  motifSortie: string | null;
  valeurCession: string | null;
}

@Injectable()
export class BiensExportService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scopes: SiteScopeService,
  ) {}

  /** Same filters as the asset list (pagination and sort are ignored: sorted by code). */
  async export(
    query: AssetsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<StreamableFile> {
    const scope = await this.scopes.getScope(actor.userId);
    const params: unknown[] = [];
    const where = ['b.deleted_at IS NULL'];
    const scopeClause = assetScopeSql(scope, params);
    pushAssetFilters(where, params, query);
    const sqlWhere = `${where.join(' AND ')} ${scopeClause}`;
    const [count] = await this.dataSource.query<{ total: number }[]>(
      `/* export-biens-compte */ SELECT count(*)::int AS total ${ASSET_LIST_FROM}
       WHERE ${sqlWhere}`,
      params,
    );
    assertExportable(count?.total ?? 0);

    return streamWorkbook(
      exportFileName('biens'),
      async (workbook, aborted) => {
        const sheet = workbook.addWorksheet('Biens', {
          views: [{ state: 'frozen', ySplit: 1 }],
        });
        writeHeader(sheet, HEADERS, WIDTHS);
        let last: string | null = null;
        for (;;) {
          if (aborted()) {
            return;
          }
          const batchParams = [...params];
          let keyset = '';
          if (last !== null) {
            batchParams.push(last);
            keyset = `AND b.code_bien > $${batchParams.length}`;
          }
          batchParams.push(EXPORT_BATCH);
          const rows = await this.dataSource.query<ExportRow[]>(
            `/* export-biens */
           SELECT b.code_bien AS "codeBien", cb.valeur AS "codeBarre",
                  b.designation, b.description,
                  c.code AS categorie, c.libelle AS "categorieLibelle",
                  f.code AS famille, f.nature,
                  s.code AS site, s.nom AS "siteNom",
                  l.code AS localisation, z.code AS zone,
                  e.code AS emplacement, e.nom AS "emplacementNom",
                  sv.code AS service, cc.code AS "centreCout",
                  fo.code AS fournisseur, fo.raison_sociale AS "fournisseurRaisonSociale",
                  b.marque, b.modele, b.numero_serie AS "numeroSerie",
                  b.numero_facture AS "numeroFacture",
                  b.numero_bon_commande AS "numeroBonCommande",
                  b.etat, b.statut,
                  to_char(b.date_acquisition, 'YYYY-MM-DD') AS "dateAcquisition",
                  to_char(b.date_mise_en_service, 'YYYY-MM-DD') AS "dateMiseEnService",
                  b.valeur_acquisition::text AS "valeurAcquisition",
                  b.valeur_residuelle::text AS "valeurResiduelle",
                  b.devise, b.mode_amortissement AS "modeAmortissement",
                  b.duree_amortissement_mois AS "dureeAmortissementMois",
                  b.taux_amortissement::text AS "tauxAmortissement",
                  b.coefficient_degressif::text AS "coefficientDegressif",
                  to_char(b.garantie_fin, 'YYYY-MM-DD') AS "garantieFin",
                  to_char(b.date_sortie, 'YYYY-MM-DD') AS "dateSortie",
                  b.motif_sortie AS "motifSortie",
                  b.valeur_cession::text AS "valeurCession"
           ${ASSET_LIST_FROM} ${EXTRA_JOINS}
           WHERE ${sqlWhere} ${keyset}
           ORDER BY b.code_bien
           LIMIT $${batchParams.length}`,
            batchParams,
          );
          for (const row of rows) {
            addDataRow(
              sheet,
              [
                row.codeBien,
                row.codeBarre,
                row.designation,
                row.description,
                row.categorie,
                row.categorieLibelle,
                row.famille,
                row.nature,
                row.site,
                row.siteNom,
                row.localisation,
                row.zone,
                row.emplacement,
                row.emplacementNom,
                row.service,
                row.centreCout,
                row.fournisseur,
                row.fournisseurRaisonSociale,
                row.marque,
                row.modele,
                row.numeroSerie,
                row.numeroFacture,
                row.numeroBonCommande,
                row.etat,
                row.statut,
                dateCell(row.dateAcquisition),
                dateCell(row.dateMiseEnService),
                moneyCell(row.valeurAcquisition),
                moneyCell(row.valeurResiduelle),
                row.devise,
                row.modeAmortissement,
                row.dureeAmortissementMois,
                moneyCell(row.tauxAmortissement),
                moneyCell(row.coefficientDegressif),
                dateCell(row.garantieFin),
                dateCell(row.dateSortie),
                row.motifSortie,
                moneyCell(row.valeurCession),
              ],
              { money: MONEY, date: DATES },
            );
          }
          if (rows.length < EXPORT_BATCH) {
            return;
          }
          last = rows[rows.length - 1].codeBien;
        }
      },
    );
  }
}
