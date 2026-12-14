import { NAVIGATION, visibleNavigation } from './navigation';

const REFERENTIALS = [
  'sites',
  'zones',
  'emplacements',
  'services',
  'centres-couts',
  'fournisseurs',
  'familles-biens',
  'categories-biens',
].map((resource) => `${resource}:read`);

const AGENT = new Set([
  ...REFERENTIALS,
  'biens:read',
  'codes-barres:read',
  'inventaires:read',
  'inventaires:create',
]);

const AUDITOR = new Set([
  ...REFERENTIALS,
  'biens:read',
  'transferts:read',
  'inventaires:read',
  'amortissements:read',
  'users:read',
  'roles:read',
  'parametres:read',
  'audit:read',
  'import-export:exporter',
]);

const labels = (permissions: Set<string>, onlyDelivered: boolean): string[] =>
  visibleNavigation(NAVIGATION, (permission) => permissions.has(permission), { onlyDelivered })
    .flatMap((group) => group.items)
    .map((item) => item.label);

describe('visibleNavigation', () => {
  it('ne montre ni Amortissements ni Journal à un agent d\'inventaire', () => {
    const items = labels(AGENT, false);
    expect(items).toContain('Biens');
    expect(items).toContain('Inventaires');
    expect(items).not.toContain('Amortissements');
    expect(items).not.toContain('Journal');
    expect(items).not.toContain('Utilisateurs');
  });

  it('montre le journal et les amortissements à un auditeur', () => {
    const items = labels(AUDITOR, false);
    expect(items).toContain('Amortissements');
    expect(items).toContain('Inventaires');
    expect(items).toContain('Journal');
    expect(items).toContain('Import / export');
  });

  it('retire les groupes devenus vides', () => {
    const groups = visibleNavigation(NAVIGATION, (permission) => permission === 'audit:read', {
      onlyDelivered: false,
    });
    expect(groups.map((group) => group.label)).toEqual(['Administration']);
  });

  it("n'affiche que les écrans livrés par défaut", () => {
    const groups = visibleNavigation(NAVIGATION, () => true);
    const items = groups.flatMap((group) => group.items);
    expect(items.every((item) => item.delivered)).toBe(true);
    const labels = items.map((item) => item.label);
    expect(labels).toContain('Tableau de bord');
    expect(labels.indexOf('Inventaires')).toBe(labels.indexOf('Codes-barres') + 1);
    expect(groups.map((group) => group.label)).not.toContain('Mouvements');
  });

  it("n'affiche rien sans permission", () => {
    expect(visibleNavigation(NAVIGATION, () => false)).toEqual([]);
  });
});
