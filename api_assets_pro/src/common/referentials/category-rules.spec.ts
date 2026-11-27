import { DepreciationMethod } from '../enums/depreciation-method.enum';
import { categoryDepreciationError } from './category-rules';

describe('categoryDepreciationError', () => {
  it('exige NON_AMORTISSABLE quand la catégorie n’est pas amortissable', () => {
    expect(
      categoryDepreciationError({
        amortissable: false,
        mode: DepreciationMethod.LINEAIRE,
        dureeMois: null,
        taux: null,
      }),
    ).toMatch(/NON_AMORTISSABLE/);
    expect(
      categoryDepreciationError({
        amortissable: false,
        mode: DepreciationMethod.NON_AMORTISSABLE,
        dureeMois: null,
        taux: null,
      }),
    ).toBeNull();
  });

  it('exige une durée positive et un taux entre 0 et 100 sinon', () => {
    expect(
      categoryDepreciationError({
        amortissable: true,
        mode: DepreciationMethod.LINEAIRE,
        dureeMois: 0,
        taux: 20,
      }),
    ).toMatch(/durée/);
    expect(
      categoryDepreciationError({
        amortissable: true,
        mode: DepreciationMethod.DEGRESSIF,
        dureeMois: 36,
        taux: 100.0001,
      }),
    ).toMatch(/taux/);
    expect(
      categoryDepreciationError({
        amortissable: true,
        mode: DepreciationMethod.LINEAIRE,
        dureeMois: 36,
        taux: 33.3333,
      }),
    ).toBeNull();
  });
});
