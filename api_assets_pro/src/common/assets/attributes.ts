import { AssetNature } from '../../modules/asset-families/enums/asset-nature.enum';

const MAX_BYTES = 10_240;
const MAX_FREE_KEYS = 20;
const REAL_ESTATE_KEYS = new Set(['superficieM2', 'titreFoncier', 'adresse']);
const VEHICLE_KEYS = new Set(['immatriculation', 'kilometrage']);

export function validateSpecificAttributes(
  nature: AssetNature,
  value: unknown,
):
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; message: string } {
  if (value === undefined || value === null) {
    return { ok: true, value: {} };
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    return {
      ok: false,
      message: 'Les attributs spécifiques doivent être un objet.',
    };
  }
  const record = value as Record<string, unknown>;
  const encoded = JSON.stringify(record);
  if (Buffer.byteLength(encoded) > MAX_BYTES) {
    return {
      ok: false,
      message: 'Les attributs spécifiques dépassent 10 Ko.',
    };
  }
  if (nature === AssetNature.IMMOBILIER) {
    return validateKnown(record, REAL_ESTATE_KEYS, (key, item) => {
      if (key === 'superficieM2') {
        return typeof item === 'number' && Number.isFinite(item) && item > 0
          ? null
          : 'La superficie doit être un nombre strictement positif.';
      }
      return typeof item === 'string'
        ? null
        : `Le champ « ${key} » doit être un texte.`;
    });
  }
  if (nature === AssetNature.VEHICULE) {
    return validateKnown(record, VEHICLE_KEYS, (key, item) => {
      if (key === 'kilometrage') {
        return typeof item === 'number' && Number.isInteger(item) && item >= 0
          ? null
          : 'Le kilométrage doit être un entier positif ou nul.';
      }
      return typeof item === 'string'
        ? null
        : 'L’immatriculation doit être un texte.';
    });
  }
  const keys = Object.keys(record);
  if (keys.length > MAX_FREE_KEYS) {
    return {
      ok: false,
      message: 'Les attributs spécifiques acceptent au plus 20 clés.',
    };
  }
  for (const key of keys) {
    const item = record[key];
    if (
      item !== null &&
      typeof item !== 'string' &&
      typeof item !== 'number' &&
      typeof item !== 'boolean'
    ) {
      return {
        ok: false,
        message: `La valeur de « ${key} » doit être simple (texte, nombre, booléen ou nul).`,
      };
    }
  }
  return { ok: true, value: record };
}

function validateKnown(
  record: Record<string, unknown>,
  allowed: Set<string>,
  check: (key: string, value: unknown) => string | null,
):
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; message: string } {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      return {
        ok: false,
        message: `La clé « ${key} » n’est pas admise pour cette nature de bien.`,
      };
    }
    const message = check(key, record[key]);
    if (message) {
      return { ok: false, message };
    }
  }
  return { ok: true, value: record };
}
