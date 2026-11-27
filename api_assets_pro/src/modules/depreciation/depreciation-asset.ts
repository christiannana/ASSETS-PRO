import {
  buildPlan,
  Plan,
  PlanInput,
} from '../../common/depreciation/depreciation-engine';
import {
  CoefficientBand,
  coefficientForDuration,
  DepreciationParameterError,
  ProrataMode,
  resolveDurationMonths,
} from '../../common/depreciation/depreciation-params';
import {
  AppliedDepreciationMethod,
  DepreciationMethod,
} from '../../common/enums/depreciation-method.enum';

/** Reasons for which an asset gets no entry (codes of `ignores`). */
export type IgnoreCode =
  | 'NON_AMORTISSABLE'
  | 'DONNEES_INCOMPLETES'
  | 'AVANT_MISE_EN_SERVICE'
  | 'TOTALEMENT_AMORTI'
  | 'SORTI'
  | 'BIEN_INTROUVABLE';

/** Asset columns the calculation needs (dates as `YYYY-MM-DD`, amounts as `numeric` strings). */
export interface DepreciableAsset {
  id: string;
  codeBien: string;
  mode: DepreciationMethod;
  dateAcquisition: string;
  dateMiseEnService: string | null;
  dateSortie: string | null;
  valeurAcquisition: string;
  valeurResiduelle: string;
  dureeMois: number | null;
  taux: string | null;
  coefficient: string | null;
}

export interface CalculationParameters {
  prorata: ProrataMode;
  bands: readonly CoefficientBand[];
}

/** Asset columns selected by the calculation and the plan, for alias `b`. */
export const ASSET_COLUMNS = `
  b.id, b.code_bien AS "codeBien", b.mode_amortissement AS "mode",
  to_char(b.date_acquisition, 'YYYY-MM-DD') AS "dateAcquisition",
  to_char(b.date_mise_en_service, 'YYYY-MM-DD') AS "dateMiseEnService",
  to_char(b.date_sortie, 'YYYY-MM-DD') AS "dateSortie",
  b.valeur_acquisition::text AS "valeurAcquisition",
  b.valeur_residuelle::text AS "valeurResiduelle",
  b.duree_amortissement_mois AS "dureeMois",
  b.taux_amortissement::text AS "taux",
  b.coefficient_degressif::text AS "coefficient"`;

export type PlanPreparation =
  | { ok: true; input: PlanInput }
  | { ok: false; code: 'NON_AMORTISSABLE' | 'DONNEES_INCOMPLETES' };

/**
 * Turns an asset into engine input. The asset's own mode, duration (or rate),
 * coefficient and dates win; the settings only fill what the asset leaves open.
 */
export function preparePlanInput(
  asset: DepreciableAsset,
  parameters: CalculationParameters,
): PlanPreparation {
  if (asset.mode === DepreciationMethod.NON_AMORTISSABLE) {
    return { ok: false, code: 'NON_AMORTISSABLE' };
  }
  const method =
    asset.mode === DepreciationMethod.LINEAIRE
      ? AppliedDepreciationMethod.LINEAIRE
      : asset.mode === DepreciationMethod.DEGRESSIF
        ? AppliedDepreciationMethod.DEGRESSIF
        : null;
  const durationMonths = resolveDurationMonths(asset.dureeMois, asset.taux);
  if (method === null || durationMonths === null) {
    return { ok: false, code: 'DONNEES_INCOMPLETES' };
  }
  const ownCoefficient =
    asset.coefficient !== null && Number(asset.coefficient) > 0
      ? asset.coefficient
      : null;
  return {
    ok: true,
    input: {
      acquisitionValue: asset.valeurAcquisition,
      residualValue: asset.valeurResiduelle,
      startDate: asset.dateMiseEnService ?? asset.dateAcquisition,
      durationMonths,
      method,
      prorata: parameters.prorata,
      coefficient:
        method === AppliedDepreciationMethod.DEGRESSIF
          ? (ownCoefficient ??
            coefficientForDuration(parameters.bands, durationMonths))
          : null,
      exitDate: asset.dateSortie,
    },
  };
}

/** Builds the plan of an asset up to `exercice`, or says why it has nothing to depreciate. */
export function buildAssetPlan(
  asset: DepreciableAsset,
  parameters: CalculationParameters,
  untilExercice?: number,
):
  | { ok: true; plan: Plan; input: PlanInput }
  | { ok: false; code: 'NON_AMORTISSABLE' | 'DONNEES_INCOMPLETES' } {
  const prepared = preparePlanInput(asset, parameters);
  if (!prepared.ok) {
    return prepared;
  }
  try {
    const input = { ...prepared.input, untilExercice };
    return { ok: true, plan: buildPlan(input), input };
  } catch (error) {
    if (error instanceof DepreciationParameterError) {
      return { ok: false, code: 'DONNEES_INCOMPLETES' };
    }
    throw error;
  }
}
