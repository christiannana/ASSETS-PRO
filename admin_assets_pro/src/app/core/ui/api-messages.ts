import { ApiError } from '../api/api-error';

const TABLES: Record<string, [string, string]> = {
  localisations: ['localisation', 'localisations'],
  zones: ['zone', 'zones'],
  emplacements: ['emplacement', 'emplacements'],
  users: ['utilisateur', 'utilisateurs'],
  services: ['service', 'services'],
  biens_immos: ['bien', 'biens'],
  categorie_biens: ['catégorie', 'catégories'],
};

/** Texte lisible des éléments encore liés, ex. « 2 localisations, 1 utilisateur ». */
export function describeDependances(error: ApiError): string {
  return error.dependances
    .map((item) => {
      const [singular, plural] = TABLES[item.table] ?? [item.table, item.table];
      return `${item.nombre} ${item.nombre > 1 ? plural : singular}`;
    })
    .join(', ');
}

/** Lignes à afficher pour une erreur d'action : message, champs refusés, éléments liés. */
export function errorLines(error: ApiError): string[] {
  const lines = [error.message];
  for (const field of error.fields) {
    lines.push(`${field.champ} : ${field.messages.join(' ')}`);
  }
  const dependances = describeDependances(error);
  if (dependances) {
    lines.push(`Éléments liés : ${dependances}.`);
  }
  return lines;
}
