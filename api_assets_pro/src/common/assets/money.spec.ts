import { compareMoney, moneyToNumber, MoneyError, parseMoney } from './money';

describe('parseMoney', () => {
  it('accepte un montant à deux décimales et le fige en chaîne', () => {
    expect(parseMoney(10.5, 'valeur')).toBe('10.50');
    expect(parseMoney(0, 'valeur')).toBe('0.00');
    expect(parseMoney(9999999999999.99, 'valeur')).toBe('9999999999999.99');
  });

  it('refuse plus de deux décimales, un négatif ou un dépassement', () => {
    expect(() => parseMoney(10.555, 'valeur')).toThrow(MoneyError);
    expect(() => parseMoney(-1, 'valeur')).toThrow(MoneyError);
    expect(() => parseMoney(10000000000000, 'valeur')).toThrow(MoneyError);
  });

  it('compare et convertit sans perdre les centimes stockés', () => {
    expect(compareMoney('10.50', '10.49')).toBe(1);
    expect(moneyToNumber('10.50')).toBe(10.5);
    expect(moneyToNumber(null)).toBeNull();
  });
});
