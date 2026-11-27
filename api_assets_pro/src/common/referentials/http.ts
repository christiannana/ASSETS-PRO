import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

export function notFound(message: string): NotFoundException {
  return new NotFoundException(message);
}

export function conflict(
  code: string,
  message: string,
  details?: Record<string, unknown>,
): ConflictException {
  return new ConflictException({
    message,
    details: { code, ...details },
  });
}

export function unprocessable(
  message: string,
  details?: Record<string, unknown>,
): UnprocessableEntityException {
  return new UnprocessableEntityException(
    details ? { message, details } : { message },
  );
}
