import { Pipe, PipeTransform } from '@angular/core';

const LOCALE = 'fr-FR';
const integer = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const rate = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 4 });

/** Pourcentage sans zéros inutiles : 12,5 ; 20. */
export function formatRate(value: number): string {
  return rate.format(value);
}

/** Entier avec séparateur de milliers. */
@Pipe({ name: 'entier' })
export class IntegerPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : integer.format(value);
  }
}

/** Montant à deux décimales. La devise s'affiche à côté, jamais codée en dur. */
@Pipe({ name: 'montant' })
export class MoneyPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : decimal.format(value);
  }
}
