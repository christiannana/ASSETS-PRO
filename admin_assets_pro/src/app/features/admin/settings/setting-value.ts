import { Setting, SettingType } from '../../../core/api/models/admin';
import { parseNumber } from '../../referentials/shared/form-utils';

/** Texte affiché dans le formulaire pour la valeur courante. */
export function toEditorText(type: SettingType, value: unknown): string {
  switch (type) {
    case 'JSON':
      return JSON.stringify(value, null, 2) ?? '';
    case 'BOOLEAN':
      return '';
    default:
      return value === null || value === undefined ? '' : String(value);
  }
}

/** Texte de la cellule du tableau : court, sur une ligne. */
export function summarize(setting: Pick<Setting, 'type' | 'valeur'>): string {
  const { type, valeur } = setting;
  if (type === 'BOOLEAN') {
    return valeur === true ? 'Oui' : 'Non';
  }
  if (type === 'JSON') {
    const text = JSON.stringify(valeur) ?? '';
    return text.length > 60 ? `${text.slice(0, 57)}…` : text;
  }
  return valeur === null || valeur === undefined ? '' : String(valeur);
}

/** Message d'erreur du texte saisi pour ce type, ou null s'il est acceptable. */
export function editorError(type: SettingType, text: string): string | null {
  if (type === 'BOOLEAN') {
    return null;
  }
  if (text.trim() === '') {
    return 'La valeur est obligatoire.';
  }
  if (type === 'NUMBER') {
    return parseNumber(text.trim()) === null ? 'La valeur doit être un nombre.' : null;
  }
  if (type === 'JSON') {
    try {
      JSON.parse(text);
    } catch {
      return 'JSON invalide.';
    }
  }
  return null;
}

/** Valeur envoyée à l'API : nombre, booléen, objet JSON ou texte selon le type. */
export function toApiValue(type: SettingType, text: string, flag: boolean): unknown {
  switch (type) {
    case 'BOOLEAN':
      return flag;
    case 'NUMBER':
      return parseNumber(text.trim());
    case 'JSON':
      return JSON.parse(text) as unknown;
    default:
      return text.trim();
  }
}
