import { BadRequestException, ValidationError } from '@nestjs/common';
import { VALIDATION_FAILED_MESSAGE } from '../errors/error-messages';

export interface FieldValidationError {
  champ: string;
  messages: string[];
}

type Translator = (field: string, original: string) => string;

const firstNumber = (message: string): string =>
  /-?\d+(\.\d+)?/.exec(message)?.[0] ?? '?';
const allowedValues = (message: string): string =>
  message.split(': ').slice(1).join(': ');

/** French translation of class-validator default messages, keyed by constraint name. */
const TRANSLATIONS: Record<string, Translator> = {
  whitelistValidation: (field) =>
    `La propriété « ${field} » n'est pas autorisée.`,
  isDefined: (field) => `Le champ « ${field} » est obligatoire.`,
  isNotEmpty: (field) => `Le champ « ${field} » est obligatoire.`,
  isString: (field) =>
    `Le champ « ${field} » doit être une chaîne de caractères.`,
  isInt: (field) => `Le champ « ${field} » doit être un nombre entier.`,
  isNumber: (field) => `Le champ « ${field} » doit être un nombre.`,
  isNumberString: (field) => `Le champ « ${field} » doit être un nombre.`,
  isDecimal: (field) => `Le champ « ${field} » doit être un nombre décimal.`,
  isPositive: (field) =>
    `Le champ « ${field} » doit être un nombre strictement positif.`,
  isBoolean: (field) => `Le champ « ${field} » doit être un booléen.`,
  isUuid: (field) =>
    `Le champ « ${field} » doit être un identifiant UUID valide.`,
  isEmail: (field) =>
    `Le champ « ${field} » doit être une adresse e-mail valide.`,
  isDateString: (field) =>
    `Le champ « ${field} » doit être une date au format ISO 8601.`,
  isIso8601: (field) =>
    `Le champ « ${field} » doit être une date au format ISO 8601.`,
  isDate: (field) => `Le champ « ${field} » doit être une date valide.`,
  isEnum: (field, original) =>
    `Le champ « ${field} » doit avoir l'une des valeurs suivantes : ${allowedValues(original)}.`,
  isIn: (field, original) =>
    `Le champ « ${field} » doit avoir l'une des valeurs suivantes : ${allowedValues(original)}.`,
  min: (field, original) =>
    `Le champ « ${field} » doit être supérieur ou égal à ${firstNumber(original)}.`,
  max: (field, original) =>
    `Le champ « ${field} » doit être inférieur ou égal à ${firstNumber(original)}.`,
  minLength: (field, original) =>
    `Le champ « ${field} » doit contenir au moins ${firstNumber(original)} caractère(s).`,
  maxLength: (field, original) =>
    `Le champ « ${field} » ne doit pas dépasser ${firstNumber(original)} caractère(s).`,
  matches: (field) => `Le champ « ${field} » n'a pas le format attendu.`,
  isArray: (field) => `Le champ « ${field} » doit être une liste.`,
  arrayNotEmpty: (field) => `La liste « ${field} » ne doit pas être vide.`,
  arrayMinSize: (field, original) =>
    `La liste « ${field} » doit contenir au moins ${firstNumber(original)} élément(s).`,
  arrayMaxSize: (field, original) =>
    `La liste « ${field} » doit contenir au plus ${firstNumber(original)} élément(s).`,
  arrayUnique: (field) =>
    `La liste « ${field} » ne doit pas contenir de doublons.`,
  isObject: (field) => `Le champ « ${field} » doit être un objet.`,
  nestedValidation: (field) =>
    `Le champ « ${field} » doit être un objet valide.`,
  isLatitude: (field) => `Le champ « ${field} » doit être une latitude valide.`,
  isLongitude: (field) =>
    `Le champ « ${field} » doit être une longitude valide.`,
  isISO4217CurrencyCode: (field) =>
    `Le champ « ${field} » doit être un code devise ISO 4217.`,
};

/** class-validator default messages start with the property name (or "property x" / "each value in"). */
function isDefaultMessage(property: string, message: string): boolean {
  return (
    message.startsWith(`${property} `) ||
    message.startsWith(`property ${property} `) ||
    message.startsWith('each value in ') ||
    message.startsWith('nested property ')
  );
}

export function translateConstraint(
  constraint: string,
  property: string,
  path: string,
  message: string,
): string {
  if (!isDefaultMessage(property, message)) {
    return message;
  }
  const translator = TRANSLATIONS[constraint];
  return translator
    ? translator(path, message)
    : `Le champ « ${path} » est invalide.`;
}

export function flattenValidationErrors(
  errors: ValidationError[],
  parentPath = '',
): FieldValidationError[] {
  return errors.flatMap((error) => {
    const path = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    const own: FieldValidationError[] = error.constraints
      ? [
          {
            champ: path,
            messages: Object.entries(error.constraints).map(
              ([constraint, message]) =>
                translateConstraint(constraint, error.property, path, message),
            ),
          },
        ]
      : [];
    return [...own, ...flattenValidationErrors(error.children ?? [], path)];
  });
}

export function validationExceptionFactory(
  errors: ValidationError[],
): BadRequestException {
  return new BadRequestException({
    message: VALIDATION_FAILED_MESSAGE,
    details: flattenValidationErrors(errors),
  });
}
