export type BiensColumnKind =
  | 'text'
  | 'longText'
  | 'date'
  | 'money'
  | 'integer'
  | 'decimal'
  | 'enum'
  | 'currency';

export interface BiensColumn {
  /** Technical header of the template (row 1 of the « Biens » sheet). */
  key: string;
  required: boolean;
  kind: BiensColumnKind;
  maxLength?: number;
  /** Shown in the « Instructions » sheet. */
  description: string;
  example: string;
  width: number;
}

/** Name of the sheet holding the assets in the template. */
export const BIENS_SHEET = 'Biens';

/** Maximum number of data rows of an import file. */
export const MAX_IMPORT_ROWS = 2_500;

/** Maximum number of worksheets in an import workbook. */
export const MAX_IMPORT_SHEETS = 2;

/** Maximum size of an import workbook. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** Number of erroneous rows kept in the error report of a job. */
export const MAX_REPORTED_ERROR_ROWS = 1_000;

export const BIENS_COLUMNS: readonly BiensColumn[] = [
  {
    key: 'code_bien',
    required: true,
    kind: 'text',
    maxLength: 40,
    description:
      'Code unique du bien (40 caractères au plus : lettres, chiffres, « _ » ou « - »). Il n’est pas généré.',
    example: 'KHB-BAT-0001',
    width: 18,
  },
  {
    key: 'designation',
    required: true,
    kind: 'text',
    maxLength: 255,
    description: 'Désignation du bien (255 caractères au plus).',
    example: 'Ordinateur portable Dell Latitude',
    width: 34,
  },
  {
    key: 'categorie',
    required: true,
    kind: 'text',
    description: 'Code d’une catégorie existante (feuille « Listes »).',
    example: 'INFO',
    width: 16,
  },
  {
    key: 'site',
    required: true,
    kind: 'text',
    description: 'Code du site (feuille « Listes »).',
    example: 'SIEGE',
    width: 14,
  },
  {
    key: 'zone',
    required: true,
    kind: 'text',
    description: 'Code de la zone du site.',
    example: 'ETAGE-1',
    width: 14,
  },
  {
    key: 'emplacement',
    required: true,
    kind: 'text',
    description:
      'Code de l’emplacement de la zone (un code d’emplacement n’est unique que dans sa zone : les colonnes site, zone et emplacement sont nécessaires).',
    example: 'BUREAU-12',
    width: 16,
  },
  {
    key: 'date_acquisition',
    required: true,
    kind: 'date',
    description:
      'Date d’acquisition, au format AAAA-MM-JJ ou JJ/MM/AAAA (ou cellule de type date). Pas de date future.',
    example: '2025-03-15',
    width: 18,
  },
  {
    key: 'valeur_acquisition',
    required: true,
    kind: 'money',
    description:
      'Valeur d’acquisition, nombre positif ou nul avec au plus deux décimales.',
    example: '850000.00',
    width: 20,
  },
  {
    key: 'etat',
    required: false,
    kind: 'enum',
    description: 'NEUF, BON, USAGE, DEFECTUEUX ou HORS_SERVICE. Défaut : BON.',
    example: 'NEUF',
    width: 14,
  },
  {
    key: 'statut',
    required: false,
    kind: 'enum',
    description:
      'EN_STOCK ou EN_SERVICE (seuls statuts autorisés à la création). Défaut : EN_STOCK.',
    example: 'EN_SERVICE',
    width: 14,
  },
  {
    key: 'devise',
    required: false,
    kind: 'currency',
    description:
      'Code devise sur trois lettres. Défaut : devise par défaut du paramétrage.',
    example: 'XAF',
    width: 10,
  },
  {
    key: 'valeur_residuelle',
    required: false,
    kind: 'money',
    description:
      'Valeur résiduelle (au plus la valeur d’acquisition). Défaut : 0.',
    example: '0',
    width: 20,
  },
  {
    key: 'service',
    required: false,
    kind: 'text',
    description: 'Code d’un service existant.',
    example: 'DSI',
    width: 14,
  },
  {
    key: 'centre_cout',
    required: false,
    kind: 'text',
    description: 'Code d’un centre de coûts existant.',
    example: 'CC-100',
    width: 14,
  },
  {
    key: 'fournisseur',
    required: false,
    kind: 'text',
    description: 'Code d’un fournisseur existant.',
    example: 'FOUR-001',
    width: 16,
  },
  {
    key: 'marque',
    required: false,
    kind: 'text',
    maxLength: 100,
    description: 'Marque (100 caractères au plus).',
    example: 'Dell',
    width: 16,
  },
  {
    key: 'modele',
    required: false,
    kind: 'text',
    maxLength: 100,
    description: 'Modèle (100 caractères au plus).',
    example: 'Latitude 5440',
    width: 18,
  },
  {
    key: 'numero_serie',
    required: false,
    kind: 'text',
    maxLength: 100,
    description:
      'Numéro de série (100 caractères au plus). Le couple marque + numéro de série doit rester unique.',
    example: 'SN-2025-0001',
    width: 18,
  },
  {
    key: 'numero_facture',
    required: false,
    kind: 'text',
    maxLength: 50,
    description: 'Numéro de facture (50 caractères au plus).',
    example: 'FAC-2025-118',
    width: 18,
  },
  {
    key: 'numero_bon_commande',
    required: false,
    kind: 'text',
    maxLength: 50,
    description: 'Numéro de bon de commande (50 caractères au plus).',
    example: 'BC-2025-044',
    width: 20,
  },
  {
    key: 'date_mise_en_service',
    required: false,
    kind: 'date',
    description:
      'Date de mise en service (pas avant la date d’acquisition), même format que l’acquisition.',
    example: '2025-03-20',
    width: 22,
  },
  {
    key: 'garantie_fin',
    required: false,
    kind: 'date',
    description:
      'Date de fin de garantie (pas avant la date d’acquisition), même format que l’acquisition.',
    example: '2028-03-15',
    width: 16,
  },
  {
    key: 'mode_amortissement',
    required: false,
    kind: 'enum',
    description:
      'LINEAIRE, DEGRESSIF ou NON_AMORTISSABLE. Défaut : celui de la catégorie (forcé à NON_AMORTISSABLE pour une catégorie non amortissable).',
    example: 'LINEAIRE',
    width: 22,
  },
  {
    key: 'duree_amortissement_mois',
    required: false,
    kind: 'integer',
    description:
      'Durée d’amortissement en mois (entier de 1 à 1200). Défaut : celle de la catégorie.',
    example: '36',
    width: 26,
  },
  {
    key: 'taux_amortissement',
    required: false,
    kind: 'decimal',
    description:
      'Taux d’amortissement annuel en pourcentage (0 à 100, quatre décimales au plus). Défaut : celui de la catégorie.',
    example: '33.3333',
    width: 22,
  },
  {
    key: 'coefficient_degressif',
    required: false,
    kind: 'decimal',
    description:
      'Coefficient dégressif (supérieur à 0, inférieur à 100, deux décimales).',
    example: '1.75',
    width: 22,
  },
  {
    key: 'description',
    required: false,
    kind: 'longText',
    maxLength: 5000,
    description: 'Description libre (5 000 caractères au plus).',
    example: '',
    width: 34,
  },
  {
    key: 'url_photo',
    required: false,
    kind: 'text',
    maxLength: 2000,
    description:
      'Adresse https de la photo du bien (2 000 caractères au plus). Laisser vide s’il n’y en a pas.',
    example: 'https://exemple.test/photos/bien-1.jpg',
    width: 42,
  },
];

export const BIENS_COLUMN_KEYS: ReadonlySet<string> = new Set(
  BIENS_COLUMNS.map((column) => column.key),
);

export const BIENS_REQUIRED_KEYS: readonly string[] = BIENS_COLUMNS.filter(
  (column) => column.required,
).map((column) => column.key);

/** Normalizes a header cell: no accent, lowercase, `_` for separators, no trailing `*`. */
export function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s*\*+\s*$/, '')
    .replace(/[\s\-.]+/g, '_');
}
