import {
  BadRequestException,
  HttpException,
  HttpStatus,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { defaultMessage } from './error-messages';

/** Errors raised by the Express body parser before reaching a route handler. */
export interface BodyParserError {
  type: string;
  status: number;
}

export function isBodyParserError(error: unknown): error is BodyParserError {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as BodyParserError).type === 'string' &&
    typeof (error as BodyParserError).status === 'number'
  );
}

export function bodyParserErrorToHttpException(
  error: BodyParserError,
): HttpException {
  switch (error.type) {
    case 'entity.parse.failed':
      return new BadRequestException(
        "Le corps de la requête n'est pas un JSON valide.",
      );
    case 'entity.too.large':
      return new PayloadTooLargeException(
        defaultMessage(HttpStatus.PAYLOAD_TOO_LARGE),
      );
    default: {
      const status =
        error.status >= 400 && error.status < 600
          ? error.status
          : HttpStatus.BAD_REQUEST;
      return new HttpException(defaultMessage(status), status);
    }
  }
}

/**
 * Express error middleware placed right after the body parsers. NestJS would otherwise
 * turn a JSON syntax error into a BadRequestException carrying the raw English parser
 * message (which also echoes part of the request body).
 */
export function bodyParserErrorMiddleware(
  error: unknown,
  _req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(
    isBodyParserError(error) ? bodyParserErrorToHttpException(error) : error,
  );
}
