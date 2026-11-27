import { unprocessable } from '../../../common/referentials/http';

/** Maximum number of rows of a data sheet of an export. */
export const EXPORT_MAX_ROWS = 100_000;

/** Rows read from the database per round trip while streaming an export. */
export const EXPORT_BATCH = 1_000;

/** Refuses an export that would exceed the limit, before any byte is streamed. */
export function assertExportable(total: number): void {
  if (total > EXPORT_MAX_ROWS) {
    throw unprocessable(
      `L’export comporte ${total.toLocaleString('fr-FR')} lignes, au-delà de la limite de ${EXPORT_MAX_ROWS.toLocaleString('fr-FR')}. Affinez les filtres.`,
      { code: 'EXPORT_TROP_VOLUMINEUX', total, limite: EXPORT_MAX_ROWS },
    );
  }
}
