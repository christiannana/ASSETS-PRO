import {
  createParamDecorator,
  CustomDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthenticatedUser } from '../interfaces/authenticated-user';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const ALLOW_PENDING_PASSWORD_CHANGE_KEY =
  'auth:allowPendingPasswordChange';
export const REQUIRED_PERMISSIONS_KEY = 'auth:requiredPermissions';
export const STRICT_THROTTLE_KEY = 'auth:strictThrottle';

/** Route reachable without an access token. */
export const Public = (): CustomDecorator<string> =>
  SetMetadata(IS_PUBLIC_KEY, true);

/** Route still reachable while the user must change their password. */
export const AllowPendingPasswordChange = (): CustomDecorator<string> =>
  SetMetadata(ALLOW_PENDING_PASSWORD_CHANGE_KEY, true);

/** Permissions (`ressource:action`) all required to reach the route. */
export const RequirePermissions = (
  ...permissions: string[]
): CustomDecorator<string> =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

/** Applies the stricter `THROTTLE_AUTH_LIMIT` rate limit. */
export const StrictThrottle = (): CustomDecorator<string> =>
  SetMetadata(STRICT_THROTTLE_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user: AuthenticatedUser }>();
    return request.user;
  },
);
