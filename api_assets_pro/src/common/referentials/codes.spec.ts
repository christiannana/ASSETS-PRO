import {
  PREFIX_CODE_PATTERN,
  REFERENCE_CODE_PATTERN,
  SITE_CODE_PATTERN,
  normalizeCode,
} from './codes';

describe('normalizeCode', () => {
  it('supprime les espaces et passe en majuscules', () => {
    expect(normalizeCode(' ab c ')).toBe('ABC');
    expect(normalizeCode('dla 01')).toBe('DLA01');
  });
});

describe('code patterns', () => {
  it('accepte un code de site alphanumérique sans tiret', () => {
    expect(SITE_CODE_PATTERN.test(normalizeCode('dla01'))).toBe(true);
    expect(SITE_CODE_PATTERN.test(normalizeCode('DLA-01'))).toBe(false);
    expect(SITE_CODE_PATTERN.test('A')).toBe(false);
  });

  it('accepte un préfixe de 2 à 10 caractères', () => {
    expect(PREFIX_CODE_PATTERN.test('INF')).toBe(true);
    expect(PREFIX_CODE_PATTERN.test('I')).toBe(false);
    expect(PREFIX_CODE_PATTERN.test('INF-1')).toBe(false);
  });

  it('accepte les tirets et underscores des autres codes', () => {
    expect(REFERENCE_CODE_PATTERN.test('DSI-SUP')).toBe(true);
    expect(REFERENCE_CODE_PATTERN.test('-DSI')).toBe(false);
  });
});
