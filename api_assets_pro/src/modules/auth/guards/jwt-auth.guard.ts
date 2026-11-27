import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AUTH_ERROR_CODES, AUTH_MESSAGES } from '../auth.constants';
import { AuthorizationService } from '../authorization/authorization.service';
import {
  ALLOW_PENDING_PASSWORD_CHANGE_KEY,
  IS_PUBLIC_KEY,
} from '../decorators/auth.decorators';
import { AuthenticatedUser } from '../interfaces/authenticated-user';
import { TokenService } from '../tokens/token.service';

export function extractBearerToken(header: string | undefined): string | null {
  if (!header) {
    return null;
  }
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) {
    return null;
  }
  return token;
}

/**
 * Global guard: every route requires a valid access token unless marked `@Public()`.
 * Rejects deleted or deactivated accounts and, while a password change is pending,
 * every route not marked `@AllowPendingPasswordChange()`.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly authorization: AuthorizationService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      throw new UnauthorizedException({
        message: AUTH_MESSAGES.AUTHENTICATION_REQUIRED,
        details: { code: AUTH_ERROR_CODES.AUTHENTIFICATION_REQUISE },
      });
    }
    const payload = await this.tokens.verifyAccessToken(token);
    if (!payload) {
      throw new UnauthorizedException({
        message: AUTH_MESSAGES.INVALID_ACCESS_TOKEN,
        details: { code: AUTH_ERROR_CODES.JETON_INVALIDE },
      });
    }
    const authorization = await this.authorization.getContext(payload.sub);
    if (!authorization || !authorization.actif) {
      throw new UnauthorizedException({
        message: AUTH_MESSAGES.INVALID_SESSION,
        details: { code: AUTH_ERROR_CODES.SESSION_INVALIDE },
      });
    }
    request.user = { ...authorization, sessionId: payload.sid };

    if (
      authorization.doitChangerMdp &&
      !this.reflector.getAllAndOverride<boolean>(
        ALLOW_PENDING_PASSWORD_CHANGE_KEY,
        targets,
      )
    ) {
      throw new ForbiddenException({
        message: AUTH_MESSAGES.PASSWORD_CHANGE_REQUIRED,
        details: { code: AUTH_ERROR_CODES.CHANGEMENT_MOT_DE_PASSE_REQUIS },
      });
    }
    return true;
  }
}
