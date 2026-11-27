import { parseDurationToSeconds } from './duration.util';

describe('parseDurationToSeconds', () => {
  it.each([
    ['45s', 45],
    ['15m', 900],
    ['12h', 43_200],
    ['7d', 604_800],
  ])('converts %s', (value, seconds) => {
    expect(parseDurationToSeconds(value)).toBe(seconds);
  });

  it.each(['', '15', '15 minutes', '1w', '-5m', '0m'])(
    'rejects %p',
    (value) => {
      expect(() => parseDurationToSeconds(value)).toThrow(/Durée invalide/);
    },
  );
});
