import { calculationRequest, exerciceOptions, exportQuery, scopeText } from './depreciation-view';

describe('depreciation-view', () => {
  it('propose deux ans devant et quinze ans derrière, du plus récent au plus ancien', () => {
    const years = exerciceOptions(2026);
    expect(years[0]).toBe(2028);
    expect(years[2]).toBe(2026);
    expect(years[years.length - 1]).toBe(2011);
    expect(years.length).toBe(18);
  });

  it('ne descend jamais sous 1900', () => {
    expect(exerciceOptions(1905).at(-1)).toBe(1900);
  });

  it('n’envoie au calcul que l’exercice, la simulation, le site et la catégorie', () => {
    expect(
      calculationRequest(2026, true, {
        siteId: 's1',
        categorieId: '',
        centreCoutId: 'cc1',
        verrouille: 'true',
      }),
    ).toEqual({ exercice: 2026, simulation: true, siteId: 's1' });
    expect(calculationRequest(2026, false, {})).toEqual({ exercice: 2026, simulation: false });
  });

  it('n’envoie à l’export que les filtres que l’API accepte, sans la recherche', () => {
    expect(
      exportQuery(2026, { siteId: 's1', centreCoutId: 'cc1', verrouille: 'false', search: 'dell' }),
    ).toEqual({ exercice: 2026, siteId: 's1', centreCoutId: 'cc1', verrouille: 'false' });
  });

  it('dit sur quoi porte un calcul', () => {
    expect(scopeText(2026, {}, '', '')).toBe(
      'l’exercice 2026, tous les sites, toutes les catégories',
    );
    expect(scopeText(2026, { siteId: 's1', categorieId: 'c1' }, 'DLA — Douala', '')).toBe(
      'l’exercice 2026, le site DLA — Douala, la catégorie choisie',
    );
  });
});
