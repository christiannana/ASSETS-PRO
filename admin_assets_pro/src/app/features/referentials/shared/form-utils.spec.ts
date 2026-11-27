import { blankToNull, normalizeCode, numberOrNull, parseNumber, REFERENCE_CODE, SITE_CODE } from './form-utils';

describe('form-utils', () => {
  it('normalise un code comme l’API : sans espaces, en majuscules', () => {
    expect(normalizeCode(' si ege 1 ')).toBe('SIEGE1');
  });

  it('accepte les codes valides et refuse les autres', () => {
    expect(SITE_CODE.pattern.test('SIEGE')).toBe(true);
    expect(SITE_CODE.pattern.test('SI-EGE')).toBe(false);
    expect(SITE_CODE.pattern.test('A')).toBe(false);
    expect(REFERENCE_CODE.pattern.test('BAT-A_1')).toBe(true);
    expect(REFERENCE_CODE.pattern.test('-BAT')).toBe(false);
  });

  it('lit un nombre avec virgule, point ou espaces', () => {
    expect(parseNumber('12,5')).toBe(12.5);
    expect(parseNumber('12.5')).toBe(12.5);
    expect(parseNumber('1 250')).toBe(1250);
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });

  it('envoie null pour une valeur facultative laissée vide', () => {
    expect(numberOrNull('  ')).toBeNull();
    expect(numberOrNull('48,85')).toBe(48.85);
    expect(blankToNull('  ')).toBeNull();
    expect(blankToNull(' Paris ')).toBe('Paris');
  });
});
