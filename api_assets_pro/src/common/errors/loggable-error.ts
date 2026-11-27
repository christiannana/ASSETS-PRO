import { QueryFailedError } from 'typeorm';

interface PostgresDriverErrorFields {
  code?: string;
  constraint?: string;
  table?: string;
}

/**
 * Strips what must never reach the logs from an error: query parameters and the
 * PostgreSQL `detail` (which repeats the offending values) of database errors.
 */
export function toLoggableError(exception: unknown): unknown {
  if (exception instanceof QueryFailedError) {
    const driverError = exception.driverError as
      PostgresDriverErrorFields | undefined;
    return {
      type: 'QueryFailedError',
      message: exception.message,
      code: driverError?.code,
      constraint: driverError?.constraint,
      table: driverError?.table,
      query: exception.query,
      stack: exception.stack,
    };
  }
  return exception;
}
