import { auditDiff } from './audit-diff';

describe('auditDiff', () => {
  it('ne retient que les champs modifiés, sans les colonnes techniques', () => {
    const diff = auditDiff(
      { designation: 'A', statut: 'EN_STOCK', version: 1, updatedAt: 'x' },
      { designation: 'B', statut: 'EN_STOCK', version: 2, updatedAt: 'y' },
    );
    expect(diff.champs).toEqual(['designation']);
    expect(diff.anciennes).toEqual({ designation: 'A' });
    expect(diff.nouvelles).toEqual({ designation: 'B' });
  });
});
