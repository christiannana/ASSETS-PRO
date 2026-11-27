import { usageCounts, usageSql } from './usage';

describe('usageCounts', () => {
  it('ignore les comptes nuls et nomme les tables concernées', () => {
    expect(
      usageCounts('site', {
        localisations: 2,
        users: 0,
        services: '1',
        biens_immos: 0,
      }),
    ).toEqual([
      { table: 'localisations', nombre: 2 },
      { table: 'services', nombre: 1 },
    ]);
  });

  it('compte les biens, les utilisateurs et les services liés à un service', () => {
    expect(usageSql('service')).toContain('biens_immos');
    expect(usageSql('service')).toContain('parent_id');
    expect(
      usageCounts('service', { services: 0, users: 3, biens_immos: 0 }),
    ).toEqual([{ table: 'users', nombre: 3 }]);
  });

  it('regroupe chaque ressource en une seule requête', () => {
    expect(usageSql('site').match(/SELECT/g)?.length).toBeGreaterThan(1);
    expect(usageSql('centre-cout')).toContain('services_centres_couts');
    expect(usageSql('fournisseur')).toContain('fournisseur_id');
    expect(usageSql('famille')).toContain('categorie_biens');
  });
});
