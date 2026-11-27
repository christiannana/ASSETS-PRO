/** Helpers turning the labels of the read services into spreadsheet cells. */
export interface Labelled {
  code?: unknown;
  nom?: unknown;
}

export interface PlaceLike {
  site: Labelled;
  localisation: Labelled;
  zone: Labelled;
  emplacement: Labelled;
}

export interface PersonLike {
  nom?: unknown;
  prenom?: unknown;
}

export function text(value: unknown): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return null;
}

/** `CODE — Nom` */
export function label(value: Labelled | null): string | null {
  return value ? `${text(value.code) ?? ''} — ${text(value.nom) ?? ''}` : null;
}

/** `Prénom Nom` */
export function person(value: PersonLike | null): string | null {
  return value
    ? [text(value.prenom), text(value.nom)].filter(Boolean).join(' ')
    : null;
}

/** `SITE / LOCALISATION / ZONE / EMPLACEMENT` (codes). */
export function placePath(value: PlaceLike | null): string | null {
  return value
    ? [value.site, value.localisation, value.zone, value.emplacement]
        .map((part) => text(part.code) ?? '')
        .join(' / ')
    : null;
}

export function dateValue(value: unknown): Date | null {
  if (value instanceof Date) {
    return value;
  }
  const raw = text(value);
  return raw ? new Date(raw) : null;
}
