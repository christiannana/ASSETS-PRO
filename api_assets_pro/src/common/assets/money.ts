import Decimal from 'decimal.js';

const MAX_AMOUNT = new Decimal('9999999999999.99');
const ROUNDING_TOLERANCE = new Decimal('0.0000001');

export class MoneyError extends Error {}

/** Parses a JSON number into a `numeric(18,2)` string. No binary arithmetic. */
export function parseMoney(value: number, label: string): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new MoneyError(`Le montant « ${label} » est invalide.`);
  }
  const decimal = new Decimal(value);
  const rounded = decimal.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  if (decimal.minus(rounded).abs().greaterThan(ROUNDING_TOLERANCE)) {
    throw new MoneyError(
      `Le montant « ${label} » accepte au plus deux décimales.`,
    );
  }
  if (rounded.isNegative() || rounded.greaterThan(MAX_AMOUNT)) {
    throw new MoneyError(
      `Le montant « ${label} » doit être compris entre 0 et 9 999 999 999 999,99.`,
    );
  }
  return rounded.toFixed(2);
}

export function moneyToNumber(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  return new Decimal(value).toNumber();
}

export function compareMoney(left: string, right: string): number {
  return new Decimal(left).comparedTo(right);
}
