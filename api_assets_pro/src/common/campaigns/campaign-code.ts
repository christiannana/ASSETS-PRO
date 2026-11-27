/** Key of the yearly counter in `sequences_codes`. */
export function campaignSequenceKey(year: number): string {
  return `INV-${year}`;
}

/** `INV-{ANNEE}-{SEQUENCE}`, at least three digits (wider past 999). */
export function formatCampaignCode(year: number, sequence: number): string {
  const width = Math.max(3, String(sequence).length);
  return `INV-${year}-${String(sequence).padStart(width, '0')}`;
}
