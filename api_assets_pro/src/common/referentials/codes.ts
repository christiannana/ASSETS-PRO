import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

/** Site codes are embedded in asset codes and therefore cannot contain a dash. */
export const SITE_CODE_PATTERN = /^[A-Z0-9]{2,15}$/;

/** Category prefix embedded in generated asset codes. */
export const PREFIX_CODE_PATTERN = /^[A-Z0-9]{2,10}$/;

/** Other reference codes (services, suppliers, families, locations, …). */
export const REFERENCE_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,29}$/;

/** Removes every space and upper-cases the code before it is stored. */
export function normalizeCode(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

export const NormalizeCode = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeCode(value) : value,
  );

function codeDecorator(pattern: RegExp, message: string): PropertyDecorator {
  return applyDecorators(
    NormalizeCode(),
    IsString({ message: 'Le code doit être une chaîne de caractères.' }),
    Matches(pattern, { message }),
  );
}

export const IsSiteCode = (): PropertyDecorator =>
  codeDecorator(
    SITE_CODE_PATTERN,
    'Le code du site doit contenir de 2 à 15 lettres ou chiffres, sans tiret.',
  );

export const IsPrefixCode = (): PropertyDecorator =>
  codeDecorator(
    PREFIX_CODE_PATTERN,
    'Le préfixe de code doit contenir de 2 à 10 lettres ou chiffres, sans tiret.',
  );

export const IsReferenceCode = (): PropertyDecorator =>
  codeDecorator(
    REFERENCE_CODE_PATTERN,
    'Le code doit commencer par une lettre ou un chiffre et ne contenir que des lettres, des chiffres, « _ » ou « - » (30 caractères au plus).',
  );
