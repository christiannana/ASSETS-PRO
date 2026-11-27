import Decimal from 'decimal.js';
import { AppliedDepreciationMethod } from '../enums/depreciation-method.enum';
import {
  addMonths,
  CalendarDate,
  daysInYear,
  firstDayOfMonthIndex,
  formatIsoDate,
  fromDayNumber,
  lastDayOfMonthIndex,
  monthIndex,
  parseIsoDate,
  toDayNumber,
} from './calendar';
import {
  DepreciationParameterError,
  MAX_DURATION_MONTHS,
  ProrataMode,
} from './depreciation-params';

/**
 * Pure depreciation engine (spec 4.9). No I/O, no clock, no floating point:
 * every amount is a `Decimal`, rounded half-up to 2 decimals, and the last
 * annuity absorbs the rounding so that the dotations add up to the base.
 */
const Dec = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

const MONTHS_PER_YEAR = 12;

export interface PlanInput {
  /** `valeur_acquisition`, `numeric(18,2)` string. */
  acquisitionValue: string;
  /** `valeur_residuelle`, `numeric(18,2)` string. */
  residualValue: string;
  /** In-service date (or acquisition date when absent), `YYYY-MM-DD`. */
  startDate: string;
  durationMonths: number;
  method: AppliedDepreciationMethod;
  prorata: ProrataMode;
  /** Resolved degressive coefficient (decimal string); required for `DEGRESSIF`. */
  coefficient?: string | null;
  /** Exit date: no dotation is booked after it. */
  exitDate?: string | null;
  /** Stops the schedule after this exercice (the plan is not built beyond). */
  untilExercice?: number;
}

export interface PlanLine {
  exercice: number;
  dateDebutPeriode: string;
  dateFinPeriode: string;
  baseAmortissable: string;
  dotation: string;
  cumulAmortissements: string;
  valeurNetteComptable: string;
  mode: AppliedDepreciationMethod;
}

export interface Plan {
  lines: PlanLine[];
  /** Civil year of the start date. */
  premierExercice: number;
  /** Last exercice of the depreciation (end of life or exit); `null` when nothing is depreciated. */
  dernierExercice: number | null;
  /** The asset left before the end of its duration. */
  sortie: boolean;
}

export type AbsenceReason =
  'AVANT_MISE_EN_SERVICE' | 'SORTI' | 'TOTALEMENT_AMORTI';

interface Overlap {
  units: number;
  unitsPerYear: number;
  from: CalendarDate;
  to: CalendarDate;
}

interface Timeline {
  firstYear: number;
  /** `null` when the life is empty (exit before the start). */
  lastYear: number | null;
  /** The schedule ends at the natural end of the duration (not at an earlier exit). */
  naturalEnd: boolean;
  overlap(year: number): Overlap | null;
}

function parseDate(value: string, label: string): CalendarDate {
  const date = parseIsoDate(value);
  if (!date) {
    throw new DepreciationParameterError(`La date « ${label} » est invalide.`);
  }
  return date;
}

/** Whole months: the month of the start (and of the exit) is counted entire. */
function monthTimeline(
  start: CalendarDate,
  durationMonths: number,
  exit: CalendarDate | null,
): Timeline {
  const first = monthIndex(start);
  const natural = first + durationMonths - 1;
  const exitIndex = exit ? monthIndex(exit) : Number.POSITIVE_INFINITY;
  const effective = Math.min(natural, exitIndex);
  const empty = effective < first;
  return {
    firstYear: start.year,
    lastYear: empty ? null : Math.floor(effective / MONTHS_PER_YEAR),
    naturalEnd: exitIndex >= natural,
    overlap(year) {
      const low = Math.max(first, year * MONTHS_PER_YEAR);
      const high = Math.min(effective, year * MONTHS_PER_YEAR + 11);
      if (empty || high < low) {
        return null;
      }
      return {
        units: high - low + 1,
        unitsPerYear: MONTHS_PER_YEAR,
        from: firstDayOfMonthIndex(low),
        to: lastDayOfMonthIndex(high),
      };
    },
  };
}

/** Real days: from the start date to the day before its anniversary, or to the exit date. */
function dayTimeline(
  start: CalendarDate,
  durationMonths: number,
  exit: CalendarDate | null,
): Timeline {
  const first = toDayNumber(start);
  const natural = toDayNumber(addMonths(start, durationMonths)) - 1;
  const exitDay = exit ? toDayNumber(exit) : Number.POSITIVE_INFINITY;
  const effective = Math.min(natural, exitDay);
  const empty = effective < first;
  return {
    firstYear: start.year,
    lastYear: empty ? null : fromDayNumber(effective).year,
    naturalEnd: exitDay >= natural,
    overlap(year) {
      const low = Math.max(first, toDayNumber({ year, month: 1, day: 1 }));
      const high = Math.min(
        effective,
        toDayNumber({ year, month: 12, day: 31 }),
      );
      if (empty || high < low) {
        return null;
      }
      return {
        units: high - low + 1,
        unitsPerYear: daysInYear(year),
        from: fromDayNumber(low),
        to: fromDayNumber(high),
      };
    },
  };
}

function round2(value: Decimal): Decimal {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

function validate(input: PlanInput): {
  base: Decimal;
  acquisition: Decimal;
  start: CalendarDate;
  exit: CalendarDate | null;
  coefficient: Decimal | null;
} {
  if (
    !Number.isInteger(input.durationMonths) ||
    input.durationMonths < 1 ||
    input.durationMonths > MAX_DURATION_MONTHS
  ) {
    throw new DepreciationParameterError(
      `La durée d’amortissement doit être un nombre entier de mois entre 1 et ${MAX_DURATION_MONTHS}.`,
    );
  }
  if (input.prorata !== 'MOIS' && input.prorata !== 'JOUR') {
    throw new DepreciationParameterError(
      'Le prorata doit valoir MOIS ou JOUR.',
    );
  }
  const acquisition = new Dec(input.acquisitionValue);
  const residual = new Dec(input.residualValue);
  if (
    !acquisition.isFinite() ||
    !residual.isFinite() ||
    acquisition.isNegative() ||
    residual.isNegative() ||
    residual.greaterThan(acquisition)
  ) {
    throw new DepreciationParameterError(
      'Les valeurs d’acquisition et résiduelle sont incohérentes.',
    );
  }
  let coefficient: Decimal | null = null;
  if (input.method === AppliedDepreciationMethod.DEGRESSIF) {
    coefficient = new Dec(input.coefficient ?? Number.NaN);
    if (!coefficient.isFinite() || coefficient.lessThanOrEqualTo(0)) {
      throw new DepreciationParameterError(
        'Le coefficient dégressif doit être un nombre positif.',
      );
    }
  } else if (input.method !== AppliedDepreciationMethod.LINEAIRE) {
    throw new DepreciationParameterError(
      'La méthode d’amortissement est inconnue.',
    );
  }
  return {
    base: acquisition.minus(residual),
    acquisition,
    start: parseDate(input.startDate, 'début d’amortissement'),
    exit: input.exitDate ? parseDate(input.exitDate, 'sortie') : null,
    coefficient,
  };
}

/**
 * Builds the depreciation schedule, one line per civil exercice.
 *
 * Linear: `base × 12 / durée` per year, prorated on the first year (and on the
 * last one when the asset leaves early); the last year of a full life books the
 * remainder. Degressive: the declining rate (`coefficient / durée en années`)
 * applies to the remaining depreciable amount of each year; the schedule switches
 * for good to linear once the linear annuity of the remainder is larger.
 */
export function buildPlan(input: PlanInput): Plan {
  const { base, acquisition, start, exit, coefficient } = validate(input);
  const timeline =
    input.prorata === 'MOIS'
      ? monthTimeline(start, input.durationMonths, exit)
      : dayTimeline(start, input.durationMonths, exit);

  const plan: Plan = {
    lines: [],
    premierExercice: timeline.firstYear,
    dernierExercice: timeline.lastYear,
    sortie: false,
  };
  const earlyExit = timeline.lastYear === null || !timeline.naturalEnd;
  plan.sortie = earlyExit;
  if (timeline.lastYear === null || base.isZero()) {
    if (base.isZero()) {
      plan.dernierExercice = null;
      plan.sortie = false;
    }
    return plan;
  }

  const years = new Dec(input.durationMonths).div(MONTHS_PER_YEAR);
  const linearAnnual = base.div(years);
  const lastYear = timeline.lastYear;
  const stopYear = Math.min(lastYear, input.untilExercice ?? lastYear);
  let remaining = base;
  let cumul = new Dec(0);
  let elapsedYears = new Dec(0);
  let switched = false;

  for (let year = timeline.firstYear; year <= stopYear; year += 1) {
    const overlap = timeline.overlap(year);
    if (!overlap) {
      continue;
    }
    const fraction = new Dec(overlap.units).div(overlap.unitsPerYear);
    let dotation: Decimal;
    if (year === lastYear && timeline.naturalEnd) {
      dotation = remaining;
    } else if (coefficient === null) {
      dotation = round2(linearAnnual.mul(fraction));
    } else {
      const yearsLeft = years.minus(elapsedYears);
      const linearOfRemaining = yearsLeft.lessThanOrEqualTo(0)
        ? remaining
        : remaining.div(yearsLeft);
      const degressive = remaining.mul(coefficient).div(years);
      if (!switched && linearOfRemaining.greaterThan(degressive)) {
        switched = true;
      }
      dotation = round2(
        (switched ? linearOfRemaining : degressive).mul(fraction),
      );
    }
    if (dotation.greaterThan(remaining)) {
      dotation = remaining;
    }
    remaining = remaining.minus(dotation);
    cumul = cumul.plus(dotation);
    elapsedYears = elapsedYears.plus(fraction);
    plan.lines.push({
      exercice: year,
      dateDebutPeriode: formatIsoDate(overlap.from),
      dateFinPeriode: formatIsoDate(overlap.to),
      baseAmortissable: base.toFixed(2),
      dotation: dotation.toFixed(2),
      cumulAmortissements: cumul.toFixed(2),
      valeurNetteComptable: acquisition.minus(cumul).toFixed(2),
      mode: input.method,
    });
  }
  return plan;
}

export function planLineFor(plan: Plan, exercice: number): PlanLine | null {
  return plan.lines.find((line) => line.exercice === exercice) ?? null;
}

/** Why an exercice has no line in a plan built up to (at least) that exercice. */
export function absenceReason(plan: Plan, exercice: number): AbsenceReason {
  if (exercice < plan.premierExercice) {
    return 'AVANT_MISE_EN_SERVICE';
  }
  return plan.sortie ? 'SORTI' : 'TOTALEMENT_AMORTI';
}
