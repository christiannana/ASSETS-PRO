import { Injectable } from '@angular/core';
import { NativeDateAdapter } from '@angular/material/core';

/**
 * `NativeDateAdapter` lit « 15/03/2026 » comme du format américain (mois 15 : date invalide).
 * Cet adaptateur comprend la saisie `jj/mm/aaaa` (séparateurs `/`, `-` ou `.`) et `aaaa-mm-jj`.
 */
@Injectable()
export class FrenchDateAdapter extends NativeDateAdapter {
  override parse(value: unknown, parseFormat?: unknown): Date | null {
    if (typeof value !== 'string') {
      return super.parse(value, parseFormat);
    }
    const text = value.trim();
    if (text === '') {
      return null;
    }
    const french = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
    if (french) {
      return this.build(Number(french[3]), Number(french[2]), Number(french[1]));
    }
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
    if (iso) {
      return this.build(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    }
    // Tout le reste est invalide : on ne laisse pas `Date.parse` deviner (« 03/15/2026 »).
    return this.invalid();
  }

  /** Date locale à minuit, ou date invalide si le jour n'existe pas (31/02). */
  private build(year: number, month: number, day: number): Date {
    const date = new Date(year, month - 1, day);
    const exists = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
    return exists ? date : this.invalid();
  }
}
