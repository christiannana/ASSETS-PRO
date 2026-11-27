import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  EntityNotFoundError,
  OptimisticLockVersionMismatchError,
  QueryFailedError,
} from 'typeorm';
import {
  bodyParserErrorToHttpException,
  isBodyParserError,
} from '../errors/body-parser-error';
import { mapDatabaseError, MappedError } from '../errors/database-error.mapper';
import { toLoggableError } from '../errors/loggable-error';
import {
  defaultMessage,
  isEnglishDefaultMessage,
  statusLabel,
  VALIDATION_FAILED_MESSAGE,
} from '../errors/error-messages';

export interface ErrorResponseBody {
  statusCode: number;
  error: string;
  message: string;
  details?: unknown;
  path: string;
  timestamp: string;
  requestId: string | null;
}

interface HttpExceptionPayload {
  message?: unknown;
  details?: unknown;
  status?: unknown;
  error?: unknown;
  info?: unknown;
}

const SERVER_ERROR_STATUS: number = HttpStatus.INTERNAL_SERVER_ERROR;
const NOT_FOUND_STATUS: number = HttpStatus.NOT_FOUND;

const ROUTE_NOT_FOUND_PATTERN =
  /^Cannot (GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD) (.+)$/;

/**
 * Global filter: every error leaves the API with the uniform format of section 8,
 * a French message and the request identifier.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request & { id?: string | number }>();
    const response = http.getResponse<Response>();

    const mapped = this.normalize(exception);
    const requestId = request.id !== undefined ? String(request.id) : null;

    if (mapped.statusCode >= SERVER_ERROR_STATUS) {
      this.logger.error({
        msg: 'Erreur serveur non gérée',
        err: toLoggableError(exception),
        requestId,
        path: request.originalUrl,
      });
    }

    if (response.headersSent) {
      return;
    }

    const body: ErrorResponseBody = {
      statusCode: mapped.statusCode,
      error: statusLabel(mapped.statusCode),
      message: mapped.message,
      ...(mapped.details !== undefined ? { details: mapped.details } : {}),
      path: request.originalUrl ?? request.url,
      timestamp: new Date().toISOString(),
      requestId,
    };

    response.status(mapped.statusCode).json(body);
  }

  normalize(exception: unknown): MappedError {
    if (exception instanceof HttpException) {
      return this.fromHttpException(exception);
    }
    if (exception instanceof QueryFailedError) {
      return (
        mapDatabaseError(exception as QueryFailedError) ?? {
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          message: defaultMessage(HttpStatus.INTERNAL_SERVER_ERROR),
        }
      );
    }
    if (exception instanceof EntityNotFoundError) {
      return {
        statusCode: HttpStatus.NOT_FOUND,
        message: defaultMessage(HttpStatus.NOT_FOUND),
      };
    }
    if (exception instanceof OptimisticLockVersionMismatchError) {
      return {
        statusCode: HttpStatus.CONFLICT,
        message:
          'La ressource a été modifiée entre-temps par un autre utilisateur. Rechargez-la puis réessayez.',
      };
    }
    if (isBodyParserError(exception)) {
      return this.fromHttpException(bodyParserErrorToHttpException(exception));
    }
    if (isUploadTooLarge(exception)) {
      return {
        statusCode: HttpStatus.PAYLOAD_TOO_LARGE,
        message: 'Le fichier dépasse la taille maximale autorisée de 100 Mo.',
      };
    }
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: defaultMessage(HttpStatus.INTERNAL_SERVER_ERROR),
    };
  }

  private fromHttpException(exception: HttpException): MappedError {
    const statusCode = exception.getStatus();
    const payload = exception.getResponse();

    if (typeof payload === 'string') {
      return { statusCode, message: this.translate(statusCode, payload) };
    }

    const { message, details, status, info } = payload as HttpExceptionPayload;

    // @nestjs/terminus failure payload: only expose the state of each indicator.
    if (
      status === 'error' &&
      info !== undefined &&
      typeof details === 'object' &&
      details
    ) {
      return {
        statusCode,
        message: 'Le service est indisponible : une dépendance ne répond pas.',
        details: Object.fromEntries(
          Object.entries(details as Record<string, { status?: string }>).map(
            ([key, value]) => [key, value?.status ?? 'down'],
          ),
        ),
      };
    }

    if (Array.isArray(message)) {
      return {
        statusCode,
        message: VALIDATION_FAILED_MESSAGE,
        details: details ?? message,
      };
    }

    return {
      statusCode,
      message:
        typeof message === 'string'
          ? this.translate(statusCode, message)
          : defaultMessage(statusCode),
      ...(details !== undefined ? { details } : {}),
    };
  }

  private translate(statusCode: number, message: string): string {
    const routeNotFound = ROUTE_NOT_FOUND_PATTERN.exec(message);
    if (statusCode === NOT_FOUND_STATUS && routeNotFound) {
      return `Route introuvable : ${routeNotFound[1]} ${routeNotFound[2]}`;
    }
    if (message.trim().length === 0 || isEnglishDefaultMessage(message)) {
      return defaultMessage(statusCode);
    }
    return message;
  }
}

function isUploadTooLarge(exception: unknown): boolean {
  if (typeof exception !== 'object' || exception === null) {
    return false;
  }
  const error = exception as { name?: string; code?: string };
  return error.name === 'MulterError' && error.code === 'LIMIT_FILE_SIZE';
}
