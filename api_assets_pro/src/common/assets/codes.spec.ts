import {
  assetSequenceKey,
  formatAssetCode,
  isValidEan13,
  replacementBarcodeValue,
} from './codes';

describe('asset codes', () => {
  it('formate la séquence sur cinq chiffres, puis s’élargit', () => {
    expect(formatAssetCode('INF', 'DLA01', 2026, 42)).toBe(
      'INF-DLA01-2026-00042',
    );
    expect(formatAssetCode('INF', 'DLA01', 2026, 100000)).toBe(
      'INF-DLA01-2026-100000',
    );
    expect(assetSequenceKey('INF', 'DLA01', 2026)).toBe('BIEN-INF-DLA01-2026');
  });

  it('réémet un code-barres sans réutiliser la valeur d’origine', () => {
    expect(replacementBarcodeValue('INF-DLA01-2026-00001', 1)).toBe(
      'INF-DLA01-2026-00001-R2',
    );
  });

  it('vérifie la clé EAN-13', () => {
    expect(isValidEan13('4006381333931')).toBe(true);
    expect(isValidEan13('4006381333932')).toBe(false);
    expect(isValidEan13('123')).toBe(false);
  });
});
