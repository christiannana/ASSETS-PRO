import { HttpStatus } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

export interface MappedError {
  statusCode: number;
  message: string;
  details?: unknown;
}

interface PostgresDriverError {
  code?: string;
  detail?: string;
  constraint?: string;
  column?: string;
  table?: string;
}

/** SQLSTATE raised by the trigger protecting the append-only audit journal. */
export const AUDIT_APPEND_ONLY_SQLSTATE = 'AP001';

const PG = {
  UNIQUE_VIOLATION: '23505',
  FOREIGN_KEY_VIOLATION: '23503',
  NOT_NULL_VIOLATION: '23502',
  CHECK_VIOLATION: '23514',
  INVALID_TEXT_REPRESENTATION: '22P02',
  STRING_DATA_RIGHT_TRUNCATION: '22001',
  NUMERIC_VALUE_OUT_OF_RANGE: '22003',
  INVALID_DATETIME_FORMAT: '22007',
  DATETIME_FIELD_OVERFLOW: '22008',
  SERIALIZATION_FAILURE: '40001',
  DEADLOCK_DETECTED: '40P01',
  LOCK_NOT_AVAILABLE: '55P03',
} as const;

function toCamelCase(column: string): string {
  return column.replace(/_([a-z0-9])/g, (_match, char: string) =>
    char.toUpperCase(),
  );
}

/**
 * Extracts column names from a PostgreSQL detail such as
 * `Key (site_id, lower((code)::text))=(..., abc) already exists.`
 * Values are deliberately not returned to avoid leaking data.
 */
export function extractKeyColumns(detail: string | undefined): string[] {
  const match = detail ? /^Key \((.+)\)=\(/.exec(detail) : null;
  if (!match) {
    return [];
  }
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of match[1]) {
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    current += char;
  }
  parts.push(current);
  return parts
    .map((part) =>
      part
        .replace(/::[a-z ]+/gi, '')
        .replace(/\b(lower|upper)\(/gi, '')
        .replace(/[()"]/g, '')
        .trim(),
    )
    .filter((column) => column.length > 0)
    .map(toCamelCase);
}

function referencedTable(detail: string | undefined): string | undefined {
  const match = detail ? /referenced from table "([^"]+)"/.exec(detail) : null;
  return match?.[1];
}

function formatFields(fields: string[]): string {
  return fields.map((field) => `« ${field} »`).join(', ');
}

export function mapDatabaseError(error: QueryFailedError): MappedError | null {
  const driverError = error.driverError as PostgresDriverError | undefined;
  const code = driverError?.code;

  switch (code) {
    case PG.UNIQUE_VIOLATION: {
      const fields = extractKeyColumns(driverError?.detail);
      return {
        statusCode: HttpStatus.CONFLICT,
        message:
          fields.length > 0
            ? `Une ressource existe déjà avec la même valeur pour ${formatFields(fields)}.`
            : 'Une ressource identique existe déjà.',
        details: { champs: fields, contrainte: driverError?.constraint },
      };
    }
    case PG.FOREIGN_KEY_VIOLATION: {
      const table = referencedTable(driverError?.detail);
      if (table) {
        return {
          statusCode: HttpStatus.CONFLICT,
          message: `Impossible de supprimer ou de modifier cette ressource : elle est encore utilisée (${table}).`,
          details: { tableLiee: table, contrainte: driverError?.constraint },
        };
      }
      const fields = extractKeyColumns(driverError?.detail);
      return {
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message:
          fields.length > 0
            ? `La référence fournie pour ${formatFields(fields)} n'existe pas.`
            : "Une référence fournie n'existe pas.",
        details: { champs: fields, contrainte: driverError?.constraint },
      };
    }
    case PG.NOT_NULL_VIOLATION: {
      const field = driverError?.column
        ? toCamelCase(driverError.column)
        : undefined;
      return {
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: field
          ? `Le champ « ${field} » est obligatoire.`
          : 'Un champ obligatoire est manquant.',
        details: field ? { champs: [field] } : undefined,
      };
    }
    case PG.CHECK_VIOLATION:
      return {
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message:
          'Une valeur ne respecte pas les règles de validation des données.',
        details: { contrainte: driverError?.constraint },
      };
    case PG.INVALID_TEXT_REPRESENTATION:
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        message: "Une valeur fournie n'a pas le format attendu.",
      };
    case PG.STRING_DATA_RIGHT_TRUNCATION:
      return {
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'Une valeur dépasse la longueur maximale autorisée.',
      };
    case PG.NUMERIC_VALUE_OUT_OF_RANGE:
      return {
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'Une valeur numérique dépasse les limites autorisées.',
      };
    case PG.INVALID_DATETIME_FORMAT:
    case PG.DATETIME_FIELD_OVERFLOW:
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Une date fournie est invalide.',
      };
    case PG.SERIALIZATION_FAILURE:
    case PG.DEADLOCK_DETECTED:
      return {
        statusCode: HttpStatus.CONFLICT,
        message: "Conflit d'accès concurrent : veuillez réessayer.",
      };
    case PG.LOCK_NOT_AVAILABLE:
      return {
        statusCode: HttpStatus.CONFLICT,
        message:
          'La ressource est verrouillée par une autre opération : veuillez réessayer.',
      };
    case AUDIT_APPEND_ONLY_SQLSTATE:
      return {
        statusCode: HttpStatus.CONFLICT,
        message:
          "Le journal d'audit est en ajout seul : il ne peut être ni modifié ni supprimé.",
      };
    default:
      return null;
  }
}
