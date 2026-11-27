import { SETTING_KEYS } from '../../modules/settings/setting-keys';
import { validateSettingValue } from './setting-values';

describe('validateSettingValue', () => {
  it('normalise la devise et le prorata', () => {
    expect(validateSettingValue(SETTING_KEYS.DEVISE_DEFAUT, ' xaf ')).toEqual({
      ok: true,
      valeur: 'XAF',
    });
    expect(
      validateSettingValue(SETTING_KEYS.AMORTISSEMENT_PRORATA, 'jour'),
    ).toEqual({ ok: true, valeur: 'JOUR' });
    expect(validateSettingValue(SETTING_KEYS.DEVISE_DEFAUT, 'EURO').ok).toBe(
      false,
    );
  });

  it('refuse un coefficient hors bornes ou une clé manquante', () => {
    expect(
      validateSettingValue(SETTING_KEYS.COEFFICIENTS_DEGRESSIFS, {
        '3-4': 1.25,
        '5-6': 1.75,
        '7+': 2.25,
      }).ok,
    ).toBe(true);
    expect(
      validateSettingValue(SETTING_KEYS.COEFFICIENTS_DEGRESSIFS, {
        '3-4': 1,
        '5-6': 1.75,
        '7+': 2.25,
      }).ok,
    ).toBe(false);
    expect(
      validateSettingValue(SETTING_KEYS.COEFFICIENTS_DEGRESSIFS, {
        '3-4': 1.25,
        '5-6': 1.75,
      }).ok,
    ).toBe(false);
  });

  it('borne les entiers de taille et de verrouillage', () => {
    expect(validateSettingValue(SETTING_KEYS.TAILLE_MAX_UPLOAD_MO, 20)).toEqual(
      { ok: true, valeur: 20 },
    );
    expect(validateSettingValue(SETTING_KEYS.TAILLE_MAX_UPLOAD_MO, 0).ok).toBe(
      false,
    );
    expect(
      validateSettingValue(SETTING_KEYS.DUREE_VERROUILLAGE_CONNEXION_MIN, 1441)
        .ok,
    ).toBe(false);
    expect(
      validateSettingValue(SETTING_KEYS.DUREE_VERROUILLAGE_CONNEXION_MIN, 15.5)
        .ok,
    ).toBe(false);
  });
});
