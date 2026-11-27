import { QueryFailedError } from 'typeorm';
import { toLoggableError } from './loggable-error';

describe('toLoggableError', () => {
  it('drops the parameters and the PostgreSQL detail of a database error', () => {
    const error = new QueryFailedError(
      'INSERT INTO users (email, mot_de_passe_hash) VALUES ($1, $2)',
      ['jean@exemple.cm', '$argon2id$secret'],
      Object.assign(new Error('duplicate key value'), {
        code: '23505',
        constraint: 'uq_users_email',
        table: 'users',
        detail: 'Key (lower(email))=(jean@exemple.cm) already exists.',
      }),
    );

    const loggable = toLoggableError(error);
    const serialized = JSON.stringify(loggable);

    expect(loggable).toMatchObject({
      type: 'QueryFailedError',
      code: '23505',
      constraint: 'uq_users_email',
      table: 'users',
    });
    expect(serialized).not.toContain('jean@exemple.cm');
    expect(serialized).not.toContain('$argon2id$secret');
  });

  it('returns other errors unchanged', () => {
    const error = new Error('boom');
    expect(toLoggableError(error)).toBe(error);
  });
});
