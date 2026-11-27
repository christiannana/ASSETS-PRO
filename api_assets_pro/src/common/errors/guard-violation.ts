import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

/** Business rule refusal, produced by pure guard functions and turned into a 403 / 409. */
export interface GuardViolation {
  status: HttpStatus.FORBIDDEN | HttpStatus.CONFLICT;
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export function guardViolationToException(
  violation: GuardViolation,
): HttpException {
  const body = {
    message: violation.message,
    details: { code: violation.code, ...violation.details },
  };
  return violation.status === HttpStatus.FORBIDDEN
    ? new ForbiddenException(body)
    : new ConflictException(body);
}

export function assertNoViolation(violation: GuardViolation | null): void {
  if (violation) {
    throw guardViolationToException(violation);
  }
}
