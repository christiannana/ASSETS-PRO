import { Logger } from '@nestjs/common';
import { SafeTypeOrmLogger } from './safe-typeorm.logger';

const SECRET_PARAMETER = '$argon2id$v=19$m=19456,t=2,p=1$secret';

describe('SafeTypeOrmLogger', () => {
  let output: unknown[];

  beforeEach(() => {
    output = [];
    for (const level of ['log', 'error', 'warn', 'debug'] as const) {
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((...args: unknown[]) => {
          output.push(args[0]);
        });
    }
  });

  afterEach(() => jest.restoreAllMocks());

  const serialized = (): string => JSON.stringify(output);

  it('never logs query parameters', () => {
    const logger = new SafeTypeOrmLogger('all');
    logger.logQuery('INSERT INTO users (mot_de_passe_hash) VALUES ($1)');
    logger.logQueryError(
      new Error('connection reset'),
      'UPDATE users SET mot_de_passe_hash = $1',
    );
    logger.logQuerySlow(1500, 'SELECT * FROM users WHERE email = $1');

    expect(output.length).toBe(3);
    expect(serialized()).not.toContain(SECRET_PARAMETER);
    expect(serialized()).not.toContain('PARAMETERS');
  });

  it('logs unexpected failures as errors and expected integrity violations at debug level', () => {
    const errorSpy = jest.spyOn(Logger.prototype, 'error');
    const debugSpy = jest.spyOn(Logger.prototype, 'debug');
    const logger = new SafeTypeOrmLogger(['error']);

    const uniqueViolation = Object.assign(new Error('duplicate key'), {
      driverError: { code: '23505' },
    });
    logger.logQueryError(uniqueViolation, 'INSERT INTO users ...');
    expect(debugSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).not.toHaveBeenCalled();

    logger.logQueryError(new Error('syntax error'), 'SELEC 1');
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it('respects the enabled categories', () => {
    const logger = new SafeTypeOrmLogger(['error', 'migration']);
    logger.logQuery('SELECT 1');
    logger.log('info', 'ignored');
    logger.logSchemaBuild('ignored');
    expect(output).toEqual([]);

    logger.logMigration('Migration exécutée');
    expect(output).toEqual(['Migration exécutée']);
  });
});
