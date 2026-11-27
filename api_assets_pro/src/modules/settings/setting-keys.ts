import { SettingType } from './enums/setting-type.enum';

export const SETTING_KEYS = {
  DEVISE_DEFAUT: 'devise_defaut',
  AMORTISSEMENT_PRORATA: 'amortissement_prorata',
  COEFFICIENTS_DEGRESSIFS: 'coefficients_degressifs',
  TAILLE_MAX_UPLOAD_MO: 'taille_max_upload_mo',
  DUREE_VERROUILLAGE_CONNEXION_MIN: 'duree_verrouillage_connexion_min',
} as const;

export interface DefaultSetting {
  cle: string;
  valeur: unknown;
  type: SettingType;
  description: string;
}

/** Initial values inserted by the seed (only when the key does not exist yet). */
export const DEFAULT_SETTINGS: readonly DefaultSetting[] = [
  {
    cle: SETTING_KEYS.DEVISE_DEFAUT,
    valeur: 'XAF',
    type: SettingType.STRING,
    description: 'Devise par défaut des montants (code ISO 4217).',
  },
  {
    cle: SETTING_KEYS.AMORTISSEMENT_PRORATA,
    valeur: 'MOIS',
    type: SettingType.STRING,
    description:
      "Mode de prorata temporis de la première annuité d'amortissement.",
  },
  {
    cle: SETTING_KEYS.COEFFICIENTS_DEGRESSIFS,
    valeur: { '3-4': 1.25, '5-6': 1.75, '7+': 2.25 },
    type: SettingType.JSON,
    description:
      "Coefficients de l'amortissement dégressif selon la durée d'utilisation (années).",
  },
  {
    cle: SETTING_KEYS.TAILLE_MAX_UPLOAD_MO,
    valeur: 20,
    type: SettingType.NUMBER,
    description: "Taille maximale d'un document téléversé (Mo).",
  },
  {
    cle: SETTING_KEYS.DUREE_VERROUILLAGE_CONNEXION_MIN,
    valeur: 15,
    type: SettingType.NUMBER,
    description:
      'Durée du verrouillage temporaire du compte après 5 échecs de connexion consécutifs (minutes).',
  },
];
