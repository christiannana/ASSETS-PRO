import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { uuidV7 } from '../../../common/ids/uuid-v7';
import { RefreshToken } from '../entities/refresh-token.entity';
import { hashToken, safeEqualHex } from './token-hash';
import { TokenService } from './token.service';

export interface RequestMetadata {
  ip: string | null;
  userAgent: string | null;
}

export interface IssuedSession {
  sessionId: string;
  refreshToken: string;
  expiresAt: Date;
}

export type RotationResult =
  | { status: 'rotated'; userId: string; session: IssuedSession }
  | { status: 'reused'; userId: string }
  | { status: 'invalid' };

/** Checks, inside the rotation transaction, that the owner may still use the API. */
export type SessionOwnerCheck = (
  userId: string,
  manager: EntityManager,
) => Promise<boolean>;

/**
 * Refresh token store. A refresh token is a JWT whose `jti` is the id of its
 * `refresh_tokens` row; only its SHA-256 digest is persisted.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tokens: TokenService,
  ) {}

  async create(
    userId: string,
    metadata: RequestMetadata,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<IssuedSession> {
    const sessionId = uuidV7();
    const refreshToken = await this.tokens.signRefreshToken(userId, sessionId);
    const expiresAt = new Date(
      Date.now() + this.tokens.refreshTtlSeconds * 1000,
    );
    await manager.insert(RefreshToken, {
      id: sessionId,
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt,
      ip: metadata.ip,
      userAgent: metadata.userAgent,
      createdBy: userId,
    });
    return { sessionId, refreshToken, expiresAt };
  }

  /**
   * Replaces the presented refresh token by a new one (rotation). Presenting a token that
   * was already revoked is treated as theft: every active session of the owner is revoked.
   */
  async rotate(
    refreshToken: string,
    metadata: RequestMetadata,
    isOwnerAllowed: SessionOwnerCheck,
  ): Promise<RotationResult> {
    const payload = await this.tokens.verifyRefreshToken(refreshToken);
    if (!payload) {
      return { status: 'invalid' };
    }
    return this.dataSource.transaction(
      async (manager): Promise<RotationResult> => {
        const current = await manager.findOne(RefreshToken, {
          where: { id: payload.jti },
          lock: { mode: 'pessimistic_write' },
        });
        if (
          !current ||
          current.userId !== payload.sub ||
          !safeEqualHex(current.tokenHash, hashToken(refreshToken))
        ) {
          return { status: 'invalid' };
        }
        if (current.revokedAt !== null) {
          await this.revokeAllForUser(current.userId, manager);
          return { status: 'reused', userId: current.userId };
        }
        if (current.expiresAt.getTime() <= Date.now()) {
          return { status: 'invalid' };
        }
        if (!(await isOwnerAllowed(current.userId, manager))) {
          await this.revokeAllForUser(current.userId, manager);
          return { status: 'invalid' };
        }
        const session = await this.create(current.userId, metadata, manager);
        await manager.update(
          RefreshToken,
          { id: current.id },
          {
            revokedAt: new Date(),
            remplaceParId: session.sessionId,
            updatedBy: current.userId,
          },
        );
        return { status: 'rotated', userId: current.userId, session };
      },
    );
  }

  /**
   * Revokes the presented refresh token (logout). Expired tokens are accepted so a client
   * can always close its session. Returns false when the token is not recognised.
   */
  async revokeToken(refreshToken: string): Promise<boolean> {
    const payload = await this.tokens.verifyRefreshToken(refreshToken, {
      ignoreExpiration: true,
    });
    if (!payload) {
      return false;
    }
    const current = await this.dataSource.manager.findOne(RefreshToken, {
      where: { id: payload.jti },
    });
    if (
      !current ||
      current.userId !== payload.sub ||
      !safeEqualHex(current.tokenHash, hashToken(refreshToken))
    ) {
      return false;
    }
    if (current.revokedAt === null) {
      await this.dataSource.manager
        .createQueryBuilder()
        .update(RefreshToken)
        .set({ revokedAt: () => 'now()', updatedBy: current.userId })
        .where('id = :id AND revoked_at IS NULL', { id: current.id })
        .execute();
    }
    return true;
  }

  /** Revokes every active refresh token of the user, optionally keeping one session. */
  async revokeAllForUser(
    userId: string,
    manager: EntityManager = this.dataSource.manager,
    exceptSessionId?: string,
  ): Promise<number> {
    const query = manager
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ revokedAt: () => 'now()' })
      .where('user_id = :userId AND revoked_at IS NULL', { userId });
    if (exceptSessionId) {
      query.andWhere('id <> :exceptSessionId', { exceptSessionId });
    }
    const result = await query.execute();
    return result.affected ?? 0;
  }
}
