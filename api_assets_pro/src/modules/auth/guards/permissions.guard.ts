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
import { hasAllPermissions } from '../authorization/permission-resolver';
import { REQUIRED_PERMISSIONS_KEY } from '../decorators/auth.decorators';
import { AuthenticatedUser } from '../interfaces/authenticated-user';

/** Global guard enforcing `@RequirePermissions(...)` (runs after the JWT guard). */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }
    const required = this.reflector.getAllAndMerge<string[]>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) {
      return true;
    }
    const user = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>().user;
    if (!user) {
      throw new UnauthorizedException({
        message: AUTH_MESSAGES.AUTHENTICATION_REQUIRED,
        details: { code: AUTH_ERROR_CODES.AUTHENTIFICATION_REQUISE },
      });
    }
    if (!hasAllPermissions(user.permissions, required, user.isAdmin)) {
      throw new ForbiddenException({
        message: AUTH_MESSAGES.PERMISSION_DENIED,
        details: {
          code: AUTH_ERROR_CODES.PERMISSION_REFUSEE,
          permissionsRequises: required,
        },
      });
    }
    return true;
  }
}
