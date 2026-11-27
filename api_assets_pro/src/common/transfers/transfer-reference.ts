/** Key of the yearly counter in `sequences_codes`. */
export function transferSequenceKey(year: number): string {
  return `TRF-${year}`;
}

/** `TRF-{ANNEE}-{SEQUENCE}`, at least five digits (wider past 99999). */
export function formatTransferReference(
  year: number,
  sequence: number,
): string {
  const width = Math.max(5, String(sequence).length);
  return `TRF-${year}-${String(sequence).padStart(width, '0')}`;
}
