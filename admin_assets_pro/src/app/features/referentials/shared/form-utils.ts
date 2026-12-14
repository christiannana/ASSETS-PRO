import { inject } from '@angular/core';
import { SchemaPath, required, validate } from '@angular/forms/signals';
import { DRAWER_CONTEXT, DrawerContext } from './referential-config';

/** Même règle que l'API : espaces retirés, majuscules. */
export function normalizeCode(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

export const SITE_CODE = {
  pattern: /^[A-Z0-9]{2,15}$/,
  message: 'De 2 à 15 lettres ou chiffres, sans tiret.',
};

export const PREFIX_CODE = {
  pattern: /^[A-Z0-9]{2,10}$/,
  message: 'De 2 à 10 lettres ou chiffres, sans tiret.',
};

export const REFERENCE_CODE = {
  pattern: /^[A-Z0-9][A-Z0-9_-]{0,29}$/,
  message: '30 caractères au plus : lettres, chiffres, « _ » ou « - », en commençant par une lettre ou un chiffre.',
};

export const ASSET_CODE = {
  pattern: /^[A-Z0-9][A-Z0-9_-]{0,39}$/,
  message:
    '40 caractères au plus : lettres, chiffres, « _ » ou « - », en commençant par une lettre ou un chiffre.',
};

/** Code obligatoire dont le format est contrôlé après normalisation (l'API fait de même). */
export function codeRules(
  path: SchemaPath<string>,
  rule: { pattern: RegExp; message: string },
  label = 'Le code',
): void {
  required(path, { message: `${label} est requis.` });
  validate(path, ({ value }) => {
    const code = normalizeCode(value());
    return code === '' || rule.pattern.test(code) ? null : { kind: 'pattern', message: rule.message };
  });
}

export function requiredText(path: SchemaPath<string>, message: string): void {
  required(path, { message });
  validate(path, ({ value }) =>
    value() !== '' && value().trim() === '' ? { kind: 'required', message } : null,
  );
}

/** Nombre optionnel saisi en texte (virgule ou point). Vide est accepté. */
export function optionalNumber(
  path: SchemaPath<string>,
  options: { label: string; min?: number; max?: number; integer?: boolean },
): void {
  validate(path, ({ value }) => {
    const raw = value().trim();
    if (raw === '') {
      return null;
    }
    const parsed = parseNumber(raw);
    if (parsed === null) {
      return { kind: 'number', message: `${options.label} doit être un nombre.` };
    }
    if (options.integer && !Number.isInteger(parsed)) {
      return { kind: 'integer', message: `${options.label} doit être un nombre entier.` };
    }
    if (options.min !== undefined && parsed < options.min) {
      return { kind: 'min', message: `${options.label} doit être supérieur ou égal à ${options.min}.` };
    }
    if (options.max !== undefined && parsed > options.max) {
      return { kind: 'max', message: `${options.label} doit être inférieur ou égal à ${options.max}.` };
    }
    return null;
  });
}

/** `12,5`, `12.5` ou `1 250` en nombre ; null si ce n'est pas un nombre. */
export function parseNumber(raw: string): number | null {
  const cleaned = raw.replace(/\s/g, '').replace(',', '.');
  if (cleaned === '' || !/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return null;
  }
  return Number(cleaned);
}

export function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

export function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : parseNumber(trimmed);
}

/** Contexte du tiroir courant, fourni par la liste. */
export function injectDrawer<T>(): DrawerContext<T> {
  return inject(DRAWER_CONTEXT) as unknown as DrawerContext<T>;
}
