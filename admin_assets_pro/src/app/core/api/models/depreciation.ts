import { Page } from './page';
import { PersonRef } from './transfers';

/** Ligne de `GET /amortissements` : une dotation enregistrée pour un bien et un exercice. */
export interface DepreciationRow {
  id: string;
  bien: { id: string; codeBien: string; designation: string; devise: string };
  categorie: { id: string; libelle: string };
  site: { id: string; nom: string };
  centreCout: { id: string; code: string } | null;
  exercice: number;
  dateDebutPeriode: string;
  dateFinPeriode: string;
  baseAmortissable: number | null;
  dotation: number | null;
  cumulAmortissements: number | null;
  valeurNetteComptable: number | null;
  mode: string;
  verrouille: boolean;
  calculeLe: string;
  calculePar: PersonRef | null;
}

/** Total d'un regroupement (catégorie ou centre de coûts). `id` vaut null pour « sans centre de coûts ». */
export interface DepreciationGroup {
  id: string | null;
  code: string | null;
  libelle: string | null;
  nombre: number;
  totalDotation: number | null;
  totalCumul: number | null;
  totalVnc: number | null;
}

/** Totaux de tout l'ensemble filtré (pas de la page affichée). */
export interface DepreciationTotals {
  exercice: number;
  nombre: number;
  totalDotation: number | null;
  totalCumul: number | null;
  totalVnc: number | null;
  parCategorie: DepreciationGroup[];
  parCentreCout: DepreciationGroup[];
}

export interface DepreciationPage extends Page<DepreciationRow> {
  totaux: DepreciationTotals;
}

/** Raisons pour lesquelles un bien n'a pas de ligne d'amortissement (`ignores[].code`). */
export type IgnoreCode =
  | 'NON_AMORTISSABLE'
  | 'DONNEES_INCOMPLETES'
  | 'AVANT_MISE_EN_SERVICE'
  | 'TOTALEMENT_AMORTI'
  | 'SORTI'
  | 'BIEN_INTROUVABLE';

export interface IgnoredAsset {
  bienId: string;
  codeBien: string | null;
  code: IgnoreCode;
}

export type CalculationAction = 'CREE' | 'MODIFIE' | 'INCHANGE' | 'VERROUILLE' | 'SUPPRIME';

export interface CalculationLine {
  bienId: string;
  codeBien: string;
  action: CalculationAction;
  dotation: number | null;
  cumulAmortissements: number | null;
  valeurNetteComptable: number | null;
  mode: string | null;
}

/** `POST /amortissements/calculer`, en simulation ou non. */
export interface CalculationResult {
  exercice: number;
  simulation: boolean;
  calcules: number;
  inchanges: number;
  verrouilles: number;
  supprimes: number;
  nombreIgnores: number;
  ignores: IgnoredAsset[];
  ignoresTronque: boolean;
  totalDotation: number | null;
  totalCumul: number | null;
  totalVnc: number | null;
  lignes: CalculationLine[];
  tronque: boolean;
}

/** `POST /amortissements/exercices/:exercice/verrouiller`. */
export interface LockResult {
  exercice: number;
  verrouilles: number;
  dejaVerrouilles: number;
  total: number;
}

/** Corps de `POST /amortissements/calculer`. `simulation` est obligatoire. */
export interface CalculationRequest {
  exercice: number;
  simulation: boolean;
  siteId?: string;
  categorieId?: string;
}
