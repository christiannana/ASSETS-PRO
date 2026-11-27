import { AssetStatus } from '../../modules/assets/enums/asset.enums';
import {
  assetDateError,
  creationStatusAllowed,
  patchStatusAllowed,
  resolveDepreciation,
} from './asset-rules';
import { DepreciationMethod } from '../enums/depreciation-method.enum';

describe('asset status and dates', () => {
  it('n’accepte à la création que le stock et le service', () => {
    expect(creationStatusAllowed(AssetStatus.EN_STOCK)).toBe(true);
    expect(creationStatusAllowed(AssetStatus.CEDE)).toBe(false);
  });

  it('laisse circuler les trois statuts opérationnels', () => {
    expect(
      patchStatusAllowed(AssetStatus.EN_STOCK, AssetStatus.EN_MAINTENANCE),
    ).toBe(true);
    expect(patchStatusAllowed(AssetStatus.EN_SERVICE, AssetStatus.CEDE)).toBe(
      false,
    );
  });

  it('ordonne les dates et refuse une acquisition future', () => {
    expect(
      assetDateError({
        dateAcquisition: '2020-01-01',
        dateMiseEnService: '2019-01-01',
      }),
    ).toMatch(/mise en service/);
    expect(assetDateError({ dateAcquisition: '2999-01-01' })).toMatch(/futur/);
    expect(
      assetDateError({
        dateAcquisition: '2020-01-01',
        garantieFin: '2021-01-01',
      }),
    ).toBeNull();
  });

  it('recopie les défauts de la catégorie et force le non amortissable', () => {
    expect(
      resolveDepreciation(
        {
          amortissable: true,
          mode: DepreciationMethod.LINEAIRE,
          duree: 36,
          taux: '33.3333',
        },
        {},
      ),
    ).toEqual({
      mode: DepreciationMethod.LINEAIRE,
      duree: 36,
      taux: '33.3333',
      coefficient: null,
    });
    expect(
      resolveDepreciation(
        {
          amortissable: false,
          mode: DepreciationMethod.LINEAIRE,
          duree: null,
          taux: null,
        },
        { mode: DepreciationMethod.DEGRESSIF },
      ).mode,
    ).toBe(DepreciationMethod.NON_AMORTISSABLE);
  });
});
