import { SETTING_KEYS } from '../../modules/settings/setting-keys';

export interface ValidatedSetting {
  valeur: unknown;
}

const COEFFICIENT_KEYS = ['3-4', '5-6', '7+'] as const;

function invalid(message: string): string {
  return message;
}

function isIntegerInRange(value: unknown, min: number, max: number): boolean {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

/**
 * Validates a setting value by key and returns the value stored in `parametres`.
 * The message is French and ready to be returned as a 422.
 */
export function validateSettingValue(
  cle: string,
  valeur: unknown,
): { ok: true; valeur: unknown } | { ok: false; message: string } {
  switch (cle) {
    case SETTING_KEYS.DEVISE_DEFAUT: {
      const code =
        typeof valeur === 'string' ? valeur.trim().toUpperCase() : '';
      if (!/^[A-Z]{3}$/.test(code)) {
        return {
          ok: false,
          message:
            'La devise par défaut doit être un code de 3 lettres majuscules.',
        };
      }
      return { ok: true, valeur: code };
    }
    case SETTING_KEYS.AMORTISSEMENT_PRORATA: {
      const mode =
        typeof valeur === 'string' ? valeur.trim().toUpperCase() : '';
      if (mode !== 'MOIS' && mode !== 'JOUR') {
        return {
          ok: false,
          message: 'Le prorata d’amortissement doit valoir MOIS ou JOUR.',
        };
      }
      return { ok: true, valeur: mode };
    }
    case SETTING_KEYS.COEFFICIENTS_DEGRESSIFS: {
      if (
        valeur === null ||
        typeof valeur !== 'object' ||
        Array.isArray(valeur)
      ) {
        return {
          ok: false,
          message:
            'Les coefficients dégressifs doivent être un objet { "3-4", "5-6", "7+" }.',
        };
      }
      const record = valeur as Record<string, unknown>;
      const keys = Object.keys(record);
      if (
        keys.length !== COEFFICIENT_KEYS.length ||
        COEFFICIENT_KEYS.some((key) => !keys.includes(key))
      ) {
        return {
          ok: false,
          message:
            'Les coefficients dégressifs doivent contenir exactement les clés « 3-4 », « 5-6 » et « 7+ ».',
        };
      }
      const normalized: Record<string, number> = {};
      for (const key of COEFFICIENT_KEYS) {
        const coefficient = record[key];
        if (
          typeof coefficient !== 'number' ||
          !Number.isFinite(coefficient) ||
          coefficient <= 1 ||
          coefficient > 3
        ) {
          return {
            ok: false,
            message: `Le coefficient « ${key} » doit être un nombre strictement supérieur à 1 et inférieur ou égal à 3.`,
          };
        }
        normalized[key] = coefficient;
      }
      return { ok: true, valeur: normalized };
    }
    case SETTING_KEYS.TAILLE_MAX_UPLOAD_MO:
      if (!isIntegerInRange(valeur, 1, 100)) {
        return {
          ok: false,
          message:
            'La taille maximale d’un document doit être un entier compris entre 1 et 100 Mo.',
        };
      }
      return { ok: true, valeur };
    case SETTING_KEYS.DUREE_VERROUILLAGE_CONNEXION_MIN:
      if (!isIntegerInRange(valeur, 1, 1440)) {
        return {
          ok: false,
          message:
            'La durée de verrouillage doit être un entier compris entre 1 et 1440 minutes.',
        };
      }
      return { ok: true, valeur };
    default:
      return {
        ok: false,
        message: invalid(
          'Cette clé de paramètre n’a pas de règle de validation.',
        ),
      };
  }
}
