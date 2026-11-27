import { DepreciationMethod } from '../enums/depreciation-method.enum';
import { AssetStatus } from '../../modules/assets/enums/asset.enums';

const OPERATIONAL = new Set<AssetStatus>([
  AssetStatus.EN_STOCK,
  AssetStatus.EN_SERVICE,
  AssetStatus.EN_MAINTENANCE,
]);

const TERMINAL = new Set<AssetStatus>([
  AssetStatus.CEDE,
  AssetStatus.MIS_AU_REBUT,
  AssetStatus.PERDU,
  AssetStatus.VOLE,
]);

export function isTerminalStatus(status: AssetStatus): boolean {
  return TERMINAL.has(status);
}

export function creationStatusAllowed(status: AssetStatus): boolean {
  return status === AssetStatus.EN_STOCK || status === AssetStatus.EN_SERVICE;
}

/** The three operational statuses may follow one another. Terminal statuses use /sortie. */
export function patchStatusAllowed(
  current: AssetStatus,
  next: AssetStatus,
): boolean {
  return OPERATIONAL.has(current) && OPERATIONAL.has(next);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isIsoDate(value: string): boolean {
  if (!DATE.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value)
  );
}

export interface AssetDates {
  dateAcquisition: string;
  dateMiseEnService?: string | null;
  garantieFin?: string | null;
  dateSortie?: string | null;
}

export function assetDateError(dates: AssetDates): string | null {
  if (!isIsoDate(dates.dateAcquisition)) {
    return 'La date d’acquisition doit avoir le format AAAA-MM-JJ.';
  }
  if (dates.dateAcquisition > todayUtc()) {
    return 'La date d’acquisition ne peut pas être dans le futur.';
  }
  if (dates.dateMiseEnService) {
    if (!isIsoDate(dates.dateMiseEnService)) {
      return 'La date de mise en service doit avoir le format AAAA-MM-JJ.';
    }
    if (dates.dateMiseEnService < dates.dateAcquisition) {
      return 'La mise en service ne peut pas précéder l’acquisition.';
    }
  }
  if (dates.garantieFin) {
    if (!isIsoDate(dates.garantieFin)) {
      return 'La fin de garantie doit avoir le format AAAA-MM-JJ.';
    }
    if (dates.garantieFin < dates.dateAcquisition) {
      return 'La fin de garantie ne peut pas précéder l’acquisition.';
    }
  }
  if (dates.dateSortie) {
    if (!isIsoDate(dates.dateSortie)) {
      return 'La date de sortie doit avoir le format AAAA-MM-JJ.';
    }
    if (dates.dateSortie < dates.dateAcquisition) {
      return 'La sortie ne peut pas précéder l’acquisition.';
    }
    if (dates.dateSortie > todayUtc()) {
      return 'La date de sortie ne peut pas être dans le futur.';
    }
  }
  return null;
}

export interface DepreciationChoice {
  mode: DepreciationMethod;
  duree: number | null;
  taux: string | null;
  coefficient: string | null;
}

/** Copies the category defaults and forces a non-depreciable category. */
export function resolveDepreciation(
  category: {
    amortissable: boolean;
    mode: DepreciationMethod;
    duree: number | null;
    taux: string | null;
  },
  input: {
    mode?: DepreciationMethod;
    duree?: number | null;
    taux?: string | null;
    coefficient?: string | null;
  },
): DepreciationChoice {
  const mode = !category.amortissable
    ? DepreciationMethod.NON_AMORTISSABLE
    : (input.mode ?? category.mode);
  return {
    mode,
    duree: input.duree !== undefined ? input.duree : category.duree,
    taux: input.taux !== undefined ? input.taux : category.taux,
    coefficient: input.coefficient ?? null,
  };
}
