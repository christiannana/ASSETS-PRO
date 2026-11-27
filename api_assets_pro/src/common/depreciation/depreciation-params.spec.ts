import {
  addMonths,
  daysInMonth,
  daysInYear,
  formatIsoDate,
  fromDayNumber,
  parseIsoDate,
  toDayNumber,
} from './calendar';
import {
  coefficientForDuration,
  DepreciationParameterError,
  parseCoefficientBands,
  parseProrata,
  resolveDurationMonths,
} from './depreciation-params';

describe('parseProrata', () => {
  it('absent → MOIS ; MOIS et JOUR acceptés ; le reste refusé', () => {
    expect(parseProrata(undefined)).toBe('MOIS');
    expect(parseProrata('JOUR')).toBe('JOUR');
    expect(parseProrata('MOIS')).toBe('MOIS');
    expect(() => parseProrata('mois')).toThrow(DepreciationParameterError);
    expect(() => parseProrata(12)).toThrow(DepreciationParameterError);
  });
});

describe('coefficients dégressifs', () => {
  it('valeurs par défaut : 3-4 → 1,25 ; 5-6 → 1,75 ; 7+ → 2,25 ; moins de 3 ans → 1', () => {
    const bands = parseCoefficientBands(undefined);
    expect(coefficientForDuration(bands, 24)).toBe('1');
    expect(coefficientForDuration(bands, 35)).toBe('1');
    expect(coefficientForDuration(bands, 36)).toBe('1.25');
    expect(coefficientForDuration(bands, 59)).toBe('1.25');
    expect(coefficientForDuration(bands, 60)).toBe('1.75');
    expect(coefficientForDuration(bands, 83)).toBe('1.75');
    expect(coefficientForDuration(bands, 84)).toBe('2.25');
    expect(coefficientForDuration(bands, 600)).toBe('2.25');
  });

  it('tranches personnalisées', () => {
    const bands = parseCoefficientBands({ '1-2': 1.5, '3+': 2 });
    expect(coefficientForDuration(bands, 12)).toBe('1.5');
    expect(coefficientForDuration(bands, 36)).toBe('2');
  });

  it.each([
    ['non objet', 'abc'],
    ['tableau', [1, 2]],
    ['clé invalide', { trois: 1.5 }],
    ['tranche à l’envers', { '5-3': 1.5 }],
    ['coefficient non numérique', { '3-4': '1.25' }],
    ['coefficient < 1', { '3-4': 0.5 }],
    ['coefficient > 10', { '3-4': 11 }],
    ['chevauchement', { '3-5': 1.25, '5-6': 1.75 }],
    ['tranche ouverte suivie d’une autre', { '3+': 1.25, '5-6': 1.75 }],
  ])('%s → DepreciationParameterError', (_label, value) => {
    expect(() => parseCoefficientBands(value)).toThrow(
      DepreciationParameterError,
    );
  });
});

describe('resolveDurationMonths', () => {
  it('la durée du bien prime sur le taux', () => {
    expect(resolveDurationMonths(36, '20')).toBe(36);
  });

  it('dérive la durée du taux : 1200 / taux, au mois près', () => {
    expect(resolveDurationMonths(null, '20')).toBe(60);
    expect(resolveDurationMonths(null, '12.5')).toBe(96);
    expect(resolveDurationMonths(null, '7')).toBe(171);
    expect(resolveDurationMonths(null, '33.33')).toBe(36);
  });

  it('données insuffisantes ou hors bornes → null', () => {
    expect(resolveDurationMonths(null, null)).toBeNull();
    expect(resolveDurationMonths(null, '0')).toBeNull();
    expect(resolveDurationMonths(null, '0.5')).toBeNull();
    expect(resolveDurationMonths(null, '2000')).toBe(1);
    expect(resolveDurationMonths(null, '200000')).toBeNull();
    expect(resolveDurationMonths(0, '20')).toBeNull();
    expect(resolveDurationMonths(1201, null)).toBeNull();
  });
});

describe('calendrier', () => {
  it('années bissextiles et durée des mois', () => {
    expect(daysInYear(2028)).toBe(366);
    expect(daysInYear(2100)).toBe(365);
    expect(daysInYear(2000)).toBe(366);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2027, 4)).toBe(30);
  });

  it('analyse stricte des dates ISO', () => {
    expect(parseIsoDate('2026-02-28')).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    });
    expect(parseIsoDate('2026-02-29')).toBeNull();
    expect(parseIsoDate('2026-2-1')).toBeNull();
    expect(parseIsoDate('2026-00-10')).toBeNull();
    expect(parseIsoDate('1899-12-31')).toBeNull();
  });

  it('numéros de jour et addition de mois', () => {
    const date = { year: 2027, month: 7, day: 1 };
    expect(formatIsoDate(fromDayNumber(toDayNumber(date)))).toBe('2027-07-01');
    expect(
      toDayNumber({ year: 2028, month: 1, day: 1 }) - toDayNumber(date),
    ).toBe(184);
    expect(formatIsoDate(addMonths(date, 36))).toBe('2030-07-01');
    expect(formatIsoDate(addMonths({ year: 2026, month: 1, day: 31 }, 1))).toBe(
      '2026-02-28',
    );
    expect(
      formatIsoDate(addMonths({ year: 2026, month: 11, day: 15 }, 3)),
    ).toBe('2027-02-15');
  });
});
