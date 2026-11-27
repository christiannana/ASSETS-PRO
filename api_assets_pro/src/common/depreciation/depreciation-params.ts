import Decimal from 'decimal.js';

/** Longest depreciation duration the engine accepts (100 years). */
export const MAX_DURATION_MONTHS = 1200;

export type ProrataMode = 'MOIS' | 'JOUR';

/** Invalid calculation parameter (setting or asset data): maps to a 422 `PARAMETRE_INVALIDE`. */
export class DepreciationParameterError extends Error {}

export interface CoefficientBand {
  /** Lower bound of the duration in years, inclusive. */
  minYears: number;
  /** Upper bound in years, exclusive; `null` for an open band (`7+`). */
  maxYearsExclusive: number | null;
  coefficient: string;
  key: string;
}

/** Initial values of the `coefficients_degressifs` setting (same as the seed). */
export const DEFAULT_COEFFICIENTS: Readonly<Record<string, number>> = {
  '3-4': 1.25,
  '5-6': 1.75,
  '7+': 2.25,
};

const BAND_RANGE = /^(\d{1,3})-(\d{1,3})$/;
const BAND_OPEN = /^(\d{1,3})\+$/;
const MAX_COEFFICIENT = new Decimal(10);

/** Prorata temporis convention; an absent setting means `MOIS`. */
export function parseProrata(value: unknown): ProrataMode {
  if (value === undefined || value === null) {
    return 'MOIS';
  }
  if (value === 'MOIS' || value === 'JOUR') {
    return value;
  }
  throw new DepreciationParameterError(
    'Le paramètre « amortissement_prorata » doit valoir MOIS ou JOUR.',
  );
}

/** Validates the `coefficients_degressifs` setting; an absent setting means the defaults. */
export function parseCoefficientBands(value: unknown): CoefficientBand[] {
  const raw =
    value === undefined || value === null ? DEFAULT_COEFFICIENTS : value;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new DepreciationParameterError(
      'Le paramètre « coefficients_degressifs » doit être un objet de tranches.',
    );
  }
  const bands: CoefficientBand[] = [];
  for (const [key, coefficient] of Object.entries(raw)) {
    const range = BAND_RANGE.exec(key);
    const open = BAND_OPEN.exec(key);
    if (!range && !open) {
      throw new DepreciationParameterError(
        `La tranche « ${key} » de « coefficients_degressifs » est invalide (formats « 3-4 » ou « 7+ »).`,
      );
    }
    const minYears = parseInt((range ?? open)![1], 10);
    const maxYearsExclusive = range ? parseInt(range[2], 10) + 1 : null;
    if (maxYearsExclusive !== null && maxYearsExclusive <= minYears) {
      throw new DepreciationParameterError(
        `La tranche « ${key} » de « coefficients_degressifs » est à l’envers.`,
      );
    }
    if (typeof coefficient !== 'number' || !Number.isFinite(coefficient)) {
      throw new DepreciationParameterError(
        `Le coefficient de la tranche « ${key} » doit être un nombre.`,
      );
    }
    const decimal = new Decimal(coefficient);
    if (decimal.lessThan(1) || decimal.greaterThan(MAX_COEFFICIENT)) {
      throw new DepreciationParameterError(
        `Le coefficient de la tranche « ${key} » doit être compris entre 1 et 10.`,
      );
    }
    bands.push({
      minYears,
      maxYearsExclusive,
      coefficient: decimal.toString(),
      key,
    });
  }
  bands.sort((a, b) => a.minYears - b.minYears);
  for (let i = 1; i < bands.length; i += 1) {
    const previous = bands[i - 1];
    if (
      previous.maxYearsExclusive === null ||
      previous.maxYearsExclusive > bands[i].minYears
    ) {
      throw new DepreciationParameterError(
        `Les tranches « ${previous.key} » et « ${bands[i].key} » de « coefficients_degressifs » se chevauchent.`,
      );
    }
  }
  return bands;
}

/**
 * Degressive coefficient for a duration. A duration below the first band
 * (under 3 years with the default table) gets coefficient 1: the degressive
 * schedule then equals the linear one (H7-07).
 */
export function coefficientForDuration(
  bands: readonly CoefficientBand[],
  durationMonths: number,
): string {
  const years = durationMonths / 12;
  const band = bands.find(
    (candidate) =>
      years >= candidate.minYears &&
      (candidate.maxYearsExclusive === null ||
        years < candidate.maxYearsExclusive),
  );
  return band?.coefficient ?? '1';
}

/**
 * Duration in months of an asset: its own duration, else `1200 / taux`
 * (taux in % per year) rounded to the nearest month. `null` when neither
 * gives a usable value.
 */
export function resolveDurationMonths(
  durationMonths: number | null,
  annualRatePercent: string | null,
): number | null {
  if (durationMonths !== null && durationMonths !== undefined) {
    return durationMonths >= 1 && durationMonths <= MAX_DURATION_MONTHS
      ? durationMonths
      : null;
  }
  if (annualRatePercent === null || annualRatePercent === undefined) {
    return null;
  }
  const rate = new Decimal(annualRatePercent);
  if (!rate.isFinite() || rate.lessThanOrEqualTo(0)) {
    return null;
  }
  const months = new Decimal(1200)
    .div(rate)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  return months.greaterThanOrEqualTo(1) &&
    months.lessThanOrEqualTo(MAX_DURATION_MONTHS)
    ? months.toNumber()
    : null;
}
