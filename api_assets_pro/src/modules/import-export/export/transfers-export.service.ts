import { Injectable, StreamableFile } from '@nestjs/common';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user';
import { TransfersQueryService } from '../../transfers/transfers-query.service';
import {
  addDataRow,
  exportFileName,
  streamWorkbook,
  writeHeader,
} from '../xlsx/xlsx-stream';
import { dateValue, label, person, placePath, text } from './labels';

@Injectable()
export class TransfersExportService {
  constructor(private readonly transfers: TransfersQueryService) {}

  /** The visibility of the transfer (site scope) is enforced by the read service: 404 otherwise. */
  async export(id: string, actor: AuthenticatedUser): Promise<StreamableFile> {
    const transfer = await this.transfers.findOne(id, actor);
    const reference = text(transfer.reference) ?? 'sans-reference';
    return streamWorkbook(
      exportFileName(`transfert-${reference}`),
      (workbook) => {
        const header = workbook.addWorksheet('Bon de transfert');
        header.columns = [
          { header: 'champ', key: 'champ', width: 30 },
          { header: 'valeur', key: 'valeur', width: 70 },
        ];
        const heading = header.getRow(1);
        heading.font = { bold: true };
        heading.commit();
        const fields: [string, unknown][] = [
          ['Référence', transfer.reference],
          ['Type', transfer.type],
          ['Statut', transfer.statut],
          ['Motif', transfer.motif],
          ['Service source', label(transfer.serviceSource)],
          ['Service destination', label(transfer.serviceDestination)],
          [
            'Emplacement destination',
            placePath(transfer.emplacementDestination),
          ],
          ['Responsable destination', person(transfer.responsableDestination)],
          ['Demandeur', person(transfer.demandeur)],
          ['Valideur', person(transfer.valideur)],
          ['Date de demande', dateValue(transfer.dateDemande)],
          ['Date de validation', dateValue(transfer.dateValidation)],
          ['Date d’exécution', dateValue(transfer.dateExecution)],
          ['Commentaire de validation', transfer.commentaireValidation],
          ['Nombre de biens', transfer.lignes.length],
          ['Édité le', new Date()],
        ];
        for (const [name, value] of fields) {
          addDataRow(header, [name, value]);
        }
        header.commit();

        const lines = workbook.addWorksheet('Biens', {
          views: [{ state: 'frozen', ySplit: 1 }],
        });
        writeHeader(
          lines,
          [
            'code_bien',
            'designation',
            'statut_bien',
            'emplacement_source',
            'service_source',
            'responsable_source',
            'etat_au_depart',
            'observation',
          ],
          [24, 36, 16, 40, 28, 28, 16, 40],
        );
        for (const line of transfer.lignes) {
          addDataRow(lines, [
            line.bien.codeBien,
            line.bien.designation,
            line.bien.statut,
            placePath(line.emplacementSource),
            label(line.serviceSource),
            person(line.responsableSource),
            line.etatAuDepart,
            line.observation,
          ]);
        }
        lines.commit();
        return Promise.resolve();
      },
    );
  }
}
