import { createsServiceCycle, SERVICE_CYCLE_SQL } from './service-cycle';

describe('createsServiceCycle', () => {
  const parents = new Map<string, string | null>([
    ['direction', null],
    ['finance', 'direction'],
    ['compta', 'finance'],
  ]);
  const parentOf = (id: string): string | null => parents.get(id) ?? null;

  it('accepte une racine et un parent qui n’est pas un descendant', () => {
    expect(createsServiceCycle('compta', null, parentOf)).toBe(false);
    expect(createsServiceCycle('compta', 'direction', parentOf)).toBe(false);
  });

  it('refuse un parent qui est le service lui-même ou un de ses descendants', () => {
    expect(createsServiceCycle('direction', 'direction', parentOf)).toBe(true);
    expect(createsServiceCycle('direction', 'compta', parentOf)).toBe(true);
    expect(createsServiceCycle('finance', 'compta', parentOf)).toBe(true);
  });

  it('s’exécute en une requête récursive', () => {
    expect(SERVICE_CYCLE_SQL).toContain('WITH RECURSIVE');
    expect(SERVICE_CYCLE_SQL).toContain('$1');
    expect(SERVICE_CYCLE_SQL).toContain('$2');
  });
});
