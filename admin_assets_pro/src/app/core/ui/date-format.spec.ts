import { formatDate, fromIsoDate, toIsoDate } from './date-format';

describe('dates sans heure', () => {
  it('relit AAAA-MM-JJ comme un jour local, sans décalage de fuseau', () => {
    const date = fromIsoDate('2026-03-01');
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(2);
    expect(date?.getDate()).toBe(1);
    expect(date?.getHours()).toBe(0);
  });

  it('refait le même texte, y compris en fin et début d’année', () => {
    for (const text of ['2026-03-01', '2026-12-31', '2027-01-01', '2028-02-29']) {
      expect(toIsoDate(fromIsoDate(text))).toBe(text);
    }
  });

  it('formate en jj/mm/aaaa et tolère l’absence', () => {
    expect(formatDate('2026-03-01')).toBe('01/03/2026');
    expect(formatDate(null)).toBe('');
    expect(fromIsoDate('n’importe quoi')).toBeNull();
    expect(toIsoDate(null)).toBe('');
  });

  it('accepte un instant ISO en ne gardant que le jour', () => {
    expect(toIsoDate(fromIsoDate('2026-03-01T00:00:00.000Z'))).toBe('2026-03-01');
  });
});
