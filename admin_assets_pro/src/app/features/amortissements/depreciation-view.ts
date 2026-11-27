import { QueryValue } from '../../core/api/http-params';
import { CalculationRequest } from '../../core/api/models/depreciation';

/** Filtres de l'écran : une chaîne vide veut dire « pas de filtre ». */
export type DepreciationFilters = Record<string, string>;

const MIN_EXERCICE = 1900;
const YEARS_AHEAD = 2;
const YEARS_BACK = 15;

/** Exercices proposés : l'année en cours, deux ans devant et quinze ans derrière (plus récent d'abord). */
export function exerciceOptions(currentYear: number): number[] {
  const years: number[] = [];
  for (
    let year = currentYear + YEARS_AHEAD;
    year >= Math.max(MIN_EXERCICE, currentYear - YEARS_BACK);
    year -= 1
  ) {
    years.push(year);
  }
  return years;
}

/**
 * Corps de `POST /amortissements/calculer`. L'API ne filtre le calcul que par site et catégorie :
 * les autres filtres de l'écran (centre de coûts, verrouillage, recherche) n'en font pas partie.
 */
export function calculationRequest(
  exercice: number,
  simulation: boolean,
  filters: DepreciationFilters,
): CalculationRequest {
  const body: CalculationRequest = { exercice, simulation };
  if (filters['siteId']) {
    body.siteId = filters['siteId'];
  }
  if (filters['categorieId']) {
    body.categorieId = filters['categorieId'];
  }
  return body;
}

/** Paramètres de l'export Excel : ceux que l'API accepte (pas de recherche). */
export function exportQuery(
  exercice: number,
  filters: DepreciationFilters,
): Record<string, QueryValue> {
  const query: Record<string, QueryValue> = { exercice };
  for (const key of ['siteId', 'categorieId', 'centreCoutId', 'verrouille']) {
    if (filters[key]) {
      query[key] = filters[key];
    }
  }
  return query;
}

/** Phrase qui dit sur quoi porte un calcul : l'exercice, le site et la catégorie. */
export function scopeText(
  exercice: number,
  filters: DepreciationFilters,
  siteLabel: string,
  categoryLabel: string,
): string {
  const site = filters['siteId'] ? `le site ${siteLabel || 'choisi'}` : 'tous les sites';
  const category = filters['categorieId']
    ? `la catégorie ${categoryLabel || 'choisie'}`
    : 'toutes les catégories';
  return `l’exercice ${exercice}, ${site}, ${category}`;
}
