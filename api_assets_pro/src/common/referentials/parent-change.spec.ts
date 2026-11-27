import { parentChangeBlocked, parentMoveAssetSql } from './parent-change';

describe('parentChangeBlocked', () => {
  it('autorise le changement quand aucun bien n’est concerné', () => {
    expect(parentChangeBlocked(0)).toBe(false);
  });

  it('refuse le changement dès qu’un bien est rattaché', () => {
    expect(parentChangeBlocked(1)).toBe(true);
  });

  it('cherche les biens dans le sous-arbre, pas seulement sur l’élément', () => {
    expect(parentMoveAssetSql('localisation')).toContain('localisation_id');
    expect(parentMoveAssetSql('service')).toContain('WITH RECURSIVE');
    expect(parentMoveAssetSql('emplacement')).toContain('emplacement_id');
    expect(parentMoveAssetSql('categorie')).toContain('categorie_id');
  });
});
