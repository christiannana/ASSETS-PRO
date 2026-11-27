import { Injectable, StreamableFile } from '@nestjs/common';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user';
import { CampaignsQueryService } from '../../inventory-campaigns/campaigns-query.service';
import {
  addDataRow,
  exportFileName,
  StreamSheet,
  streamWorkbook,
  writeHeader,
} from '../xlsx/xlsx-stream';
import { assertExportable, EXPORT_BATCH } from './export-limits';
import { dateValue, person, placePath, text } from './labels';

type CampaignLine = Awaited<
  ReturnType<CampaignsQueryService['linesAfter']>
>[number];

const LINE_HEADERS = [
  'code_bien',
  'designation',
  'code_scanne',
  'statut_ligne',
  'emplacement_theorique',
  'emplacement_constate',
  'etat_constate',
  'scanne_par',
  'scanne_le',
  'ecart_valide',
  'ecart_valide_le',
  'ecart_applique_le',
  'commentaire',
];
const LINE_WIDTHS = [24, 34, 24, 18, 40, 40, 16, 28, 20, 14, 20, 20, 40];

@Injectable()
export class CampaignReportService {
  constructor(private readonly campaigns: CampaignsQueryService) {}

  /** Visibility (campaign of the user's sites or assigned to the user) is checked by `findOne`. */
  async export(id: string, actor: AuthenticatedUser): Promise<StreamableFile> {
    const campaign = await this.campaigns.findOne(id, actor);
    const [lineCount, gapCount] = await Promise.all([
      this.campaigns.countLines(id, false),
      this.campaigns.countLines(id, true),
    ]);
    assertExportable(lineCount);
    assertExportable(gapCount);
    const code = text(campaign.code) ?? 'sans-code';

    return streamWorkbook(
      exportFileName(`rapport-inventaire-${code}`),
      async (workbook, aborted) => {
        const summary = workbook.addWorksheet('Synthèse');
        summary.columns = [
          { header: 'champ', key: 'champ', width: 32 },
          { header: 'valeur', key: 'valeur', width: 60 },
        ];
        const heading = summary.getRow(1);
        heading.font = { bold: true };
        heading.commit();
        const perimeter = campaign.perimetres
          .map((item) =>
            [item.site, item.localisation, item.zone]
              .map((part) => (part ? (text(part.code) ?? '') : ''))
              .filter((part) => part !== '')
              .join(' / '),
          )
          .join(' ; ');
        const fields: [string, unknown][] = [
          ['Campagne', campaign.code],
          ['Libellé', campaign.libelle],
          ['Statut', campaign.statut],
          ['Date de début', text(campaign.dateDebut)],
          ['Date de fin', text(campaign.dateFin)],
          ['Date de clôture', dateValue(campaign.dateCloture)],
          ['Responsable', person(campaign.responsable)],
          ['Périmètre', perimeter],
          ['Agents affectés', campaign.agents.length],
          ['Biens attendus', campaign.avancement.total],
          ['Biens traités', campaign.avancement.traitees],
          ['Taux de couverture (%)', campaign.avancement.tauxCouverture],
          ['Surplus', campaign.avancement.surplus],
          ...Object.entries(campaign.avancement.parStatut).map(
            ([status, count]): [string, unknown] => [`Lignes ${status}`, count],
          ),
          ['Édité le', new Date()],
        ];
        for (const [name, value] of fields) {
          addDataRow(summary, [name, value]);
        }
        summary.commit();

        for (const [name, gapsOnly] of [
          ['Lignes', false],
          ['Écarts', true],
        ] as const) {
          const sheet = workbook.addWorksheet(name, {
            views: [{ state: 'frozen', ySplit: 1 }],
          });
          writeHeader(sheet, LINE_HEADERS, LINE_WIDTHS);
          await this.writeLines(sheet, id, gapsOnly, aborted);
          sheet.commit();
        }
      },
    );
  }

  private async writeLines(
    sheet: StreamSheet,
    id: string,
    gapsOnly: boolean,
    aborted: () => boolean,
  ): Promise<void> {
    let after: string | null = null;
    for (;;) {
      if (aborted()) {
        return;
      }
      const lines: CampaignLine[] = await this.campaigns.linesAfter(id, {
        gapsOnly,
        after,
        limit: EXPORT_BATCH,
      });
      for (const line of lines) {
        addDataRow(sheet, [
          line.bien ? text(line.bien.codeBien) : null,
          line.bien ? text(line.bien.designation) : null,
          line.codeScanne,
          line.statutLigne,
          placePath(line.emplacementTheorique),
          placePath(line.emplacementConstate),
          line.etatConstate,
          person(line.scannePar),
          dateValue(line.scanneLe),
          line.ecartValide ? 'Oui' : 'Non',
          dateValue(line.ecartValideLe),
          dateValue(line.ecartAppliqueLe),
          line.commentaire,
        ]);
      }
      if (lines.length < EXPORT_BATCH) {
        return;
      }
      after = text(lines[lines.length - 1].id);
    }
  }
}
