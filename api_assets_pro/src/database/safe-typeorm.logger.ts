import { Logger } from '@nestjs/common';
import type { Logger as TypeOrmLogger, LoggerOptions } from 'typeorm';

type LogCategory = 'query' | 'error' | 'schema' | 'warn' | 'info' | 'log';

interface DriverErrorLike {
  code?: unknown;
  driverError?: { code?: unknown };
}

/** SQLSTATE classes raised for expected business conflicts (unique / FK / check / audit trigger). */
const EXPECTED_ERROR_CODE = /^(23\d{3}|AP001)$/;

function errorCode(error: unknown): string | undefined {
  const candidate = error as DriverErrorLike | undefined;
  const code = candidate?.driverError?.code ?? candidate?.code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * TypeORM logger that never writes query parameters: they may contain password hashes,
 * token hashes or personal data. Expected integrity violations, already translated into
 * 409/422 responses, are logged at debug level only.
 */
export class SafeTypeOrmLogger implements TypeOrmLogger {
  private readonly logger = new Logger('TypeORM');

  constructor(private readonly options: LoggerOptions = ['error']) {}

  logQuery(query: string): void {
    if (this.isEnabled('query')) {
      this.logger.debug(`query: ${query}`);
    }
  }

  logQueryError(error: string | Error, query: string): void {
    if (!this.isEnabled('error')) {
      return;
    }
    const message = typeof error === 'string' ? error : error.message;
    const code = errorCode(error);
    const entry = { msg: 'Échec de requête SQL', code, error: message, query };
    if (code && EXPECTED_ERROR_CODE.test(code)) {
      this.logger.debug(entry);
    } else {
      this.logger.error(entry);
    }
  }

  logQuerySlow(time: number, query: string): void {
    this.logger.warn({ msg: 'Requête SQL lente', durationMs: time, query });
  }

  logSchemaBuild(message: string): void {
    if (this.isEnabled('schema')) {
      this.logger.log(message);
    }
  }

  logMigration(message: string): void {
    this.logger.log(message);
  }

  log(level: 'log' | 'info' | 'warn', message: unknown): void {
    if (!this.isEnabled(level)) {
      return;
    }
    if (level === 'warn') {
      this.logger.warn(message);
    } else {
      this.logger.log(message);
    }
  }

  private isEnabled(category: LogCategory): boolean {
    const options = this.options;
    if (options === true || options === 'all') {
      return true;
    }
    return Array.isArray(options) && options.includes(category);
  }
}
