import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AppConfiguration } from '../../../config/configuration';
import { JWT_AUDIENCE, JWT_ISSUER } from '../auth.constants';

export interface AccessTokenPayload {
  sub: string;
  /** Id of the refresh token row (session) the access token was issued with. */
  sid: string;
  typ: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  /** Id of the `refresh_tokens` row. */
  jti: string;
  typ: 'refresh';
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

/** Signs and verifies the HS256 access / refresh JWTs (distinct secrets). */
@Injectable()
export class TokenService {
  private readonly jwtConfig: AppConfiguration['jwt'];

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService<AppConfiguration, true>,
  ) {
    this.jwtConfig = config.get('jwt', { infer: true });
  }

  get accessTtlSeconds(): number {
    return this.jwtConfig.accessTtlSeconds;
  }

  get refreshTtlSeconds(): number {
    return this.jwtConfig.refreshTtlSeconds;
  }

  signAccessToken(userId: string, sessionId: string): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: userId,
      sid: sessionId,
      typ: 'access',
    };
    return this.jwt.signAsync(payload, {
      secret: this.jwtConfig.accessSecret,
      expiresIn: this.jwtConfig.accessTtlSeconds,
      algorithm: 'HS256',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  }

  signRefreshToken(userId: string, tokenId: string): Promise<string> {
    const payload: RefreshTokenPayload = {
      sub: userId,
      jti: tokenId,
      typ: 'refresh',
    };
    return this.jwt.signAsync(payload, {
      secret: this.jwtConfig.refreshSecret,
      expiresIn: this.jwtConfig.refreshTtlSeconds,
      algorithm: 'HS256',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload | null> {
    const payload = await this.verify(token, this.jwtConfig.accessSecret);
    if (
      payload?.typ !== 'access' ||
      !isUuid(payload.sub) ||
      !isUuid(payload.sid)
    ) {
      return null;
    }
    return { sub: payload.sub, sid: payload.sid, typ: 'access' };
  }

  async verifyRefreshToken(
    token: string,
    options: { ignoreExpiration?: boolean } = {},
  ): Promise<RefreshTokenPayload | null> {
    const payload = await this.verify(
      token,
      this.jwtConfig.refreshSecret,
      options.ignoreExpiration,
    );
    if (
      payload?.typ !== 'refresh' ||
      !isUuid(payload.sub) ||
      !isUuid(payload.jti)
    ) {
      return null;
    }
    return { sub: payload.sub, jti: payload.jti, typ: 'refresh' };
  }

  private async verify(
    token: string,
    secret: string,
    ignoreExpiration = false,
  ): Promise<Record<string, unknown> | null> {
    try {
      return await this.jwt.verifyAsync<Record<string, unknown>>(token, {
        secret,
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        ignoreExpiration,
      });
    } catch {
      return null;
    }
  }
}
