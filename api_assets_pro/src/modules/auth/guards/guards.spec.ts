import {
  ExecutionContext,
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AuthorizationContext,
  AuthorizationService,
} from '../authorization/authorization.service';
import {
  AllowPendingPasswordChange,
  Public,
  RequirePermissions,
} from '../decorators/auth.decorators';
import { AccessTokenPayload, TokenService } from '../tokens/token.service';
import { extractBearerToken, JwtAuthGuard } from './jwt-auth.guard';
import { PermissionsGuard } from './permissions.guard';

class SampleController {
  @Public()
  open(): void {}

  protectedRoute(): void {}

  @AllowPendingPasswordChange()
  me(): void {}

  @RequirePermissions('biens:read', 'biens:create')
  createAsset(): void {}
}

const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SESSION_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function httpContext(
  handler: keyof SampleController,
  request: Record<string, unknown>,
): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => SampleController.prototype[handler],
    getClass: () => SampleController,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function authorizationContext(
  overrides: Partial<AuthorizationContext> = {},
): AuthorizationContext {
  return {
    userId: USER_ID,
    actif: true,
    doitChangerMdp: false,
    isAdmin: false,
    roles: [],
    permissions: new Set(),
    siteIds: [],
    ...overrides,
  };
}

function errorCode(error: unknown): unknown {
  return (
    (error as HttpException).getResponse() as { details?: { code?: unknown } }
  ).details?.code;
}

describe('extractBearerToken', () => {
  it('extracts the token of a Bearer header only', () => {
    expect(extractBearerToken('Bearer abc.def')).toBe('abc.def');
    expect(extractBearerToken('bearer abc')).toBe('abc');
    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken('Basic abc')).toBeNull();
    expect(extractBearerToken('Bearer')).toBeNull();
    expect(extractBearerToken('Bearer a b')).toBeNull();
  });
});

describe('JwtAuthGuard', () => {
  const verifyAccessToken = jest.fn<
    Promise<AccessTokenPayload | null>,
    [string]
  >();
  const getContext = jest.fn<Promise<AuthorizationContext | null>, [string]>();
  const guard = new JwtAuthGuard(
    new Reflector(),
    { verifyAccessToken } as unknown as TokenService,
    { getContext } as unknown as AuthorizationService,
  );
  const validPayload: AccessTokenPayload = {
    sub: USER_ID,
    sid: SESSION_ID,
    typ: 'access',
  };

  beforeEach(() => {
    verifyAccessToken.mockReset();
    getContext.mockReset();
  });

  it('lets @Public() routes through without a token', async () => {
    await expect(
      guard.canActivate(httpContext('open', { headers: {} })),
    ).resolves.toBe(true);
    expect(verifyAccessToken).not.toHaveBeenCalled();
  });

  it('requires a bearer token elsewhere', async () => {
    await expect(
      guard.canActivate(httpContext('protectedRoute', { headers: {} })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an invalid access token', async () => {
    verifyAccessToken.mockResolvedValue(null);
    const promise = guard.canActivate(
      httpContext('protectedRoute', { headers: { authorization: 'Bearer x' } }),
    );
    await expect(promise).rejects.toThrow(UnauthorizedException);
    await promise.catch((error: unknown) =>
      expect(errorCode(error)).toBe('JETON_INVALIDE'),
    );
  });

  it('rejects deleted and deactivated accounts', async () => {
    verifyAccessToken.mockResolvedValue(validPayload);
    getContext.mockResolvedValueOnce(null);
    await expect(
      guard.canActivate(
        httpContext('protectedRoute', {
          headers: { authorization: 'Bearer x' },
        }),
      ),
    ).rejects.toThrow(UnauthorizedException);

    getContext.mockResolvedValueOnce(authorizationContext({ actif: false }));
    await expect(
      guard.canActivate(
        httpContext('protectedRoute', {
          headers: { authorization: 'Bearer x' },
        }),
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('attaches the authenticated user to the request', async () => {
    verifyAccessToken.mockResolvedValue(validPayload);
    getContext.mockResolvedValue(authorizationContext());
    const request: Record<string, unknown> = {
      headers: { authorization: 'Bearer x' },
    };
    await expect(
      guard.canActivate(httpContext('protectedRoute', request)),
    ).resolves.toBe(true);
    expect(request.user).toMatchObject({
      userId: USER_ID,
      sessionId: SESSION_ID,
    });
  });

  it('blocks every route but the allowed ones while a password change is pending', async () => {
    verifyAccessToken.mockResolvedValue(validPayload);
    getContext.mockResolvedValue(
      authorizationContext({ doitChangerMdp: true }),
    );
    const headers = { authorization: 'Bearer x' };

    const blocked = guard.canActivate(
      httpContext('protectedRoute', { headers }),
    );
    await expect(blocked).rejects.toThrow(ForbiddenException);
    await blocked.catch((error: unknown) =>
      expect(errorCode(error)).toBe('CHANGEMENT_MOT_DE_PASSE_REQUIS'),
    );

    await expect(
      guard.canActivate(httpContext('me', { headers })),
    ).resolves.toBe(true);
  });
});

describe('PermissionsGuard', () => {
  const guard = new PermissionsGuard(new Reflector());

  it('allows routes without required permission', () => {
    expect(guard.canActivate(httpContext('protectedRoute', {}))).toBe(true);
  });

  it('requires every listed permission', () => {
    const user = authorizationContext({
      permissions: new Set(['biens:read', 'biens:create']),
    });
    expect(guard.canActivate(httpContext('createAsset', { user }))).toBe(true);

    const partial = authorizationContext({
      permissions: new Set(['biens:read']),
    });
    try {
      guard.canActivate(httpContext('createAsset', { user: partial }));
      fail('expected a 403');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as HttpException).getResponse()).toMatchObject({
        details: {
          code: 'PERMISSION_REFUSEE',
          permissionsRequises: ['biens:read', 'biens:create'],
        },
      });
    }
  });

  it('always allows an administrator', () => {
    const admin = authorizationContext({ isAdmin: true });
    expect(guard.canActivate(httpContext('createAsset', { user: admin }))).toBe(
      true,
    );
  });

  it('refuses an unauthenticated request on a protected route', () => {
    expect(() => guard.canActivate(httpContext('createAsset', {}))).toThrow(
      UnauthorizedException,
    );
  });
});
