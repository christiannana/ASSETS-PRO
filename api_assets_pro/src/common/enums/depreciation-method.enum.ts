export enum DepreciationMethod {
  LINEAIRE = 'LINEAIRE',
  DEGRESSIF = 'DEGRESSIF',
  NON_AMORTISSABLE = 'NON_AMORTISSABLE',
}

/** Method actually applied to a computed depreciation entry (a non-depreciable asset has no entry). */
export enum AppliedDepreciationMethod {
  LINEAIRE = 'LINEAIRE',
  DEGRESSIF = 'DEGRESSIF',
}
