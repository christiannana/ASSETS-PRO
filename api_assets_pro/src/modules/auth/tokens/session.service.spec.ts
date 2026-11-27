import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { AppConfiguration } from '../../../config/configuration';
import { SessionService } from './session.service';
import { hashToken } from './token-hash';
import { TokenService } from './token.service';

interface Row {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  remplaceParId: string | null;
}

const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_USER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const metadata = { ip: '127.0.0.1', userAgent: 'jest' };

function buildStore() {
  const rows = new Map<string, Row>();

  const queryBuilder = () => {
    let params: Record<string, unknown> = {};
    const qb = {
      update: () => qb,
      set: () => qb,
      where: (_sql: string, values: Record<string, unknown>) => {
        params = { ...params, ...values };
        return qb;
      },
      andWhere: (_sql: string, values: Record<string, unknown>) => {
        params = { ...params, ...values };
        return qb;
      },
      execute: () => {
        let affected = 0;
        for (const row of rows.values()) {
          const matches =
            row.revokedAt === null &&
            (params.id !== undefined
              ? row.id === params.id
              : row.userId === params.userId &&
                row.id !== params.exceptSessionId);
          if (matches) {
            row.revokedAt = new Date();
            affected += 1;
          }
        }
        return Promise.resolve({ affected });
      },
    };
    return qb;
  };

  const manager = {
    findOne: jest.fn((_entity: unknown, options: { where: { id: string } }) =>
      Promise.resolve(rows.get(options.where.id) ?? null),
    ),
    insert: jest.fn(
      (_entity: unknown, values: Omit<Row, 'revokedAt' | 'remplaceParId'>) => {
        rows.set(values.id, {
          ...values,
          revokedAt: null,
          remplaceParId: null,
        });
        return Promise.resolve();
      },
    ),
    update: jest.fn(
      (_entity: unknown, criteria: { id: string }, values: Partial<Row>) => {
        Object.assign(rows.get(criteria.id) as Row, values);
        return Promise.resolve();
      },
    ),
    createQueryBuilder: jest.fn(queryBuilder),
  };
  const dataSource = {
    manager,
    transaction: <T>(work: (m: typeof manager) => Promise<T>) => work(manager),
  } as unknown as DataSource;
  return { rows, dataSource };
}

function buildTokenService(): TokenService {
  const jwt: AppConfiguration['jwt'] = {
    accessSecret: 'a'.repeat(48),
    accessTtlSeconds: 900,
    refreshSecret: 'r'.repeat(48),
    refreshTtlSeconds: 7 * 86400,
    passwordResetTtlMinutes: 60,
  };
  const config = {
    get: () => jwt,
  } as unknown as ConfigService<AppConfiguration, true>;
  return new TokenService(new JwtService(), config);
}

describe('SessionService', () => {
  const allowOwner = () => Promise.resolve(true);
  let rows: Map<string, Row>;
  let sessions: SessionService;
  let tokens: TokenService;

  beforeEach(() => {
    const store = buildStore();
    rows = store.rows;
    tokens = buildTokenService();
    sessions = new SessionService(store.dataSource, tokens);
  });

  it('stores only the SHA-256 of the refresh token, the jti being the row id', async () => {
    const session = await sessions.create(USER, metadata);
    const row = rows.get(session.sessionId) as Row;
    expect(row.tokenHash).toBe(hashToken(session.refreshToken));
    expect(row.tokenHash).not.toBe(session.refreshToken);
    await expect(
      tokens.verifyRefreshToken(session.refreshToken),
    ).resolves.toEqual({
      sub: USER,
      jti: session.sessionId,
      typ: 'refresh',
    });
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6 * 86400_000);
  });

  it('rotates the token: the old one is revoked and points to its replacement', async () => {
    const first = await sessions.create(USER, metadata);
    const result = await sessions.rotate(
      first.refreshToken,
      metadata,
      allowOwner,
    );

    expect(result.status).toBe('rotated');
    if (result.status !== 'rotated') return;
    const old = rows.get(first.sessionId) as Row;
    expect(old.revokedAt).not.toBeNull();
    expect(old.remplaceParId).toBe(result.session.sessionId);
    expect(result.session.refreshToken).not.toBe(first.refreshToken);
    expect(rows.get(result.session.sessionId)?.revokedAt).toBeNull();
  });

  it('detects the reuse of a revoked token and revokes every session of the user', async () => {
    const first = await sessions.create(USER, metadata);
    const otherDevice = await sessions.create(USER, metadata);
    const foreign = await sessions.create(OTHER_USER, metadata);
    const rotated = await sessions.rotate(
      first.refreshToken,
      metadata,
      allowOwner,
    );
    expect(rotated.status).toBe('rotated');

    const replay = await sessions.rotate(
      first.refreshToken,
      metadata,
      allowOwner,
    );

    expect(replay).toEqual({ status: 'reused', userId: USER });
    for (const row of rows.values()) {
      if (row.userId === USER) {
        expect(row.revokedAt).not.toBeNull();
      }
    }
    expect(rows.get(otherDevice.sessionId)?.revokedAt).not.toBeNull();
    expect(rows.get(foreign.sessionId)?.revokedAt).toBeNull();
  });

  it('rejects a forged, unknown or mismatching token', async () => {
    await expect(
      sessions.rotate('not-a-jwt', metadata, allowOwner),
    ).resolves.toEqual({ status: 'invalid' });

    const session = await sessions.create(USER, metadata);
    (rows.get(session.sessionId) as Row).tokenHash = hashToken('another');
    await expect(
      sessions.rotate(session.refreshToken, metadata, allowOwner),
    ).resolves.toEqual({ status: 'invalid' });

    rows.clear();
    await expect(
      sessions.rotate(session.refreshToken, metadata, allowOwner),
    ).resolves.toEqual({ status: 'invalid' });
  });

  it('refuses an expired row', async () => {
    const session = await sessions.create(USER, metadata);
    (rows.get(session.sessionId) as Row).expiresAt = new Date(
      Date.now() - 1000,
    );
    await expect(
      sessions.rotate(session.refreshToken, metadata, allowOwner),
    ).resolves.toEqual({ status: 'invalid' });
  });

  it('refuses and closes the sessions of a deactivated owner', async () => {
    const session = await sessions.create(USER, metadata);
    const result = await sessions.rotate(session.refreshToken, metadata, () =>
      Promise.resolve(false),
    );
    expect(result).toEqual({ status: 'invalid' });
    expect(rows.get(session.sessionId)?.revokedAt).not.toBeNull();
    expect(rows.size).toBe(1);
  });

  it('revokes the presented token on logout, after which it counts as reused', async () => {
    const session = await sessions.create(USER, metadata);
    await expect(sessions.revokeToken(session.refreshToken)).resolves.toBe(
      true,
    );
    expect(rows.get(session.sessionId)?.revokedAt).not.toBeNull();
    await expect(sessions.revokeToken(session.refreshToken)).resolves.toBe(
      true,
    );
    await expect(sessions.revokeToken('garbage')).resolves.toBe(false);

    const replay = await sessions.rotate(
      session.refreshToken,
      metadata,
      allowOwner,
    );
    expect(replay.status).toBe('reused');
  });

  it('can revoke every session but the current one', async () => {
    const current = await sessions.create(USER, metadata);
    const other = await sessions.create(USER, metadata);
    await expect(
      sessions.revokeAllForUser(USER, undefined, current.sessionId),
    ).resolves.toBe(1);
    expect(rows.get(current.sessionId)?.revokedAt).toBeNull();
    expect(rows.get(other.sessionId)?.revokedAt).not.toBeNull();
  });
});
