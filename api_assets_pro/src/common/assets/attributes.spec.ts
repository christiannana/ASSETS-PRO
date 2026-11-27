import { AssetNature } from '../../modules/asset-families/enums/asset-nature.enum';
import { validateSpecificAttributes } from './attributes';

describe('validateSpecificAttributes', () => {
  it('accepte l’immobilier et refuse une clé inconnue', () => {
    expect(
      validateSpecificAttributes(AssetNature.IMMOBILIER, {
        superficieM2: 120.5,
        titreFoncier: 'TF-1',
      }).ok,
    ).toBe(true);
    expect(
      validateSpecificAttributes(AssetNature.IMMOBILIER, { etage: 2 }).ok,
    ).toBe(false);
    expect(
      validateSpecificAttributes(AssetNature.IMMOBILIER, { superficieM2: 0 })
        .ok,
    ).toBe(false);
  });

  it('contrôle le véhicule et laisse les autres natures libres', () => {
    expect(
      validateSpecificAttributes(AssetNature.VEHICULE, {
        immatriculation: 'LT-123',
        kilometrage: 10,
      }).ok,
    ).toBe(true);
    expect(
      validateSpecificAttributes(AssetNature.MATERIEL_INFORMATIQUE, {
        processeur: 'i5',
        portable: true,
      }).ok,
    ).toBe(true);
    expect(
      validateSpecificAttributes(AssetNature.AUTRE, { detail: { a: 1 } }).ok,
    ).toBe(false);
  });
});
