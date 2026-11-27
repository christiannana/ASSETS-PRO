import { DepreciationMethod } from '../enums/depreciation-method.enum';

export interface CategoryDepreciationInput {
  amortissable: boolean;
  mode: DepreciationMethod;
  dureeMois: number | null;
  taux: number | null;
}

/**
 * Rules checked before the database constraint, so the client gets a French
 * message. A non-depreciable category must use NON_AMORTISSABLE. A depreciable
 * one needs a positive duration and a rate between 0 and 100 (percentage).
 */
export function categoryDepreciationError(
  input: CategoryDepreciationInput,
): string | null {
  if (!input.amortissable) {
    if (input.mode !== DepreciationMethod.NON_AMORTISSABLE) {
      return 'Une catégorie non amortissable doit avoir le mode NON_AMORTISSABLE.';
    }
    return null;
  }
  if (input.mode === DepreciationMethod.NON_AMORTISSABLE) {
    return 'Une catégorie amortissable ne peut pas avoir le mode NON_AMORTISSABLE.';
  }
  if (input.dureeMois === null || input.dureeMois <= 0) {
    return "La durée d'amortissement par défaut doit être un nombre de mois strictement positif.";
  }
  if (
    input.taux === null ||
    !Number.isFinite(input.taux) ||
    input.taux < 0 ||
    input.taux > 100
  ) {
    return 'Le taux par défaut doit être un pourcentage compris entre 0 et 100.';
  }
  return null;
}
