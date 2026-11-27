import { HttpErrorResponse } from '@angular/common/http';

/** Erreur de validation d'un champ, telle que l'API la renvoie (`details: [{ champ, messages }]`). */
export interface FieldError {
  champ: string;
  messages: string[];
}

/** Élément encore lié à une ressource qu'on voulait supprimer (409 `RESSOURCE_UTILISEE`). */
export interface Dependance {
  table: string;
  nombre: number;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string | null,
    readonly requestId: string | null,
    readonly fields: FieldError[] = [],
    readonly dependances: Dependance[] = [],
  ) {
    super(message);
  }
}

interface ErrorBody {
  message?: unknown;
  requestId?: unknown;
  details?: unknown;
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (error instanceof HttpErrorResponse) {
    const body = isRecord(error.error) ? (error.error as ErrorBody) : null;
    const message =
      typeof body?.message === 'string' && body.message.length > 0
        ? body.message
        : 'Une erreur est survenue.';
    return new ApiError(
      error.status,
      message,
      readCode(body?.details),
      readRequestId(body?.requestId),
      readFields(body?.details),
      readDependances(body?.details),
    );
  }
  return new ApiError(0, 'Une erreur est survenue.', null, null);
}

export function readCode(details: unknown): string | null {
  if (!isRecord(details) || typeof details['code'] !== 'string') {
    return null;
  }
  return details['code'];
}

function readFields(details: unknown): FieldError[] {
  if (!Array.isArray(details)) {
    return [];
  }
  return details.flatMap((item: unknown) => {
    if (!isRecord(item) || typeof item['champ'] !== 'string' || !Array.isArray(item['messages'])) {
      return [];
    }
    const messages = item['messages'].filter((message): message is string => typeof message === 'string');
    return [{ champ: item['champ'], messages }];
  });
}

function readDependances(details: unknown): Dependance[] {
  if (!isRecord(details) || !Array.isArray(details['dependances'])) {
    return [];
  }
  return details['dependances'].flatMap((item: unknown) => {
    if (!isRecord(item) || typeof item['table'] !== 'string' || typeof item['nombre'] !== 'number') {
      return [];
    }
    return [{ table: item['table'], nombre: item['nombre'] }];
  });
}

function readRequestId(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
