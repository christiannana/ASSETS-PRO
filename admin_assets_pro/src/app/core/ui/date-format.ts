const DATE_TIME = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short' });

/** `12/03/2026 14:05`, ou une chaîne vide si la date est absente ou illisible. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : DATE_TIME.format(date);
}

/**
 * Date sans heure de l'API (`AAAA-MM-JJ`) en `12/03/2026`. On ne passe jamais par un fuseau :
 * le jour affiché est exactement celui que l'API a envoyé.
 */
export function formatDate(value: string | null | undefined): string {
  const parsed = fromIsoDate(value);
  return parsed ? DATE.format(parsed) : '';
}

/** `AAAA-MM-JJ` (ou un instant ISO) en date locale à minuit ; null si illisible. */
export function fromIsoDate(value: string | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  if (!match) {
    return null;
  }
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Date locale en `AAAA-MM-JJ`, sans décalage de fuseau (pas de `toISOString`). */
export function toIsoDate(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) {
    return '';
  }
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${month}-${day}`;
}
