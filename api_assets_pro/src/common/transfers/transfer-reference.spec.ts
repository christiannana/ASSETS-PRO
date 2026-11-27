import {
  formatTransferReference,
  transferSequenceKey,
} from './transfer-reference';

describe('référence de transfert', () => {
  it('formate TRF-{année}-{séquence sur 5 chiffres}', () => {
    expect(formatTransferReference(2026, 1)).toBe('TRF-2026-00001');
    expect(formatTransferReference(2026, 42)).toBe('TRF-2026-00042');
    expect(formatTransferReference(2027, 99999)).toBe('TRF-2027-99999');
  });

  it('élargit l’affichage au-delà de 99999', () => {
    expect(formatTransferReference(2026, 100000)).toBe('TRF-2026-100000');
    expect(formatTransferReference(2026, 1234567)).toBe('TRF-2026-1234567');
  });

  it('utilise une séquence par année', () => {
    expect(transferSequenceKey(2026)).toBe('TRF-2026');
    expect(transferSequenceKey(2027)).not.toBe(transferSequenceKey(2026));
  });
});
