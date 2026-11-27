/** `{PREFIXE}-{CODE_SITE}-{ANNEE}-{SEQUENCE}` with at least five digits. */
export function formatAssetCode(
  prefix: string,
  siteCode: string,
  year: number,
  sequence: number,
): string {
  const width = Math.max(5, String(sequence).length);
  return `${prefix}-${siteCode}-${year}-${String(sequence).padStart(width, '0')}`;
}

export function assetSequenceKey(
  prefix: string,
  siteCode: string,
  year: number,
): string {
  return `BIEN-${prefix}-${siteCode}-${year}`;
}

/** First barcode is the asset code. A reissue is `{code}-R{alreadyIssued + 1}`. */
export function replacementBarcodeValue(
  codeBien: string,
  alreadyIssued: number,
): string {
  return `${codeBien}-R${alreadyIssued + 1}`;
}

export function isValidEan13(value: string): boolean {
  if (!/^\d{13}$/.test(value)) {
    return false;
  }
  let sum = 0;
  for (let index = 0; index < 12; index += 1) {
    const digit = Number(value[index]);
    sum += index % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(value[12]);
}
