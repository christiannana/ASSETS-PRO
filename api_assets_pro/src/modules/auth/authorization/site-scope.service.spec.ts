import {
  AuthorizationContext,
  AuthorizationService,
} from './authorization.service';
import {
  canAccessSite,
  resolveSiteScope,
  SiteScopeService,
} from './site-scope.service';

const SITE_A = '11111111-1111-4111-8111-111111111111';
const SITE_B = '22222222-2222-4222-8222-222222222222';

function context(
  overrides: Partial<AuthorizationContext>,
): AuthorizationContext {
  return {
    userId: 'u1',
    actif: true,
    doitChangerMdp: false,
    isAdmin: false,
    roles: [],
    permissions: new Set(),
    siteIds: [],
    ...overrides,
  };
}

describe('site scope', () => {
  it('gives every site to an administrator, assigned or not', () => {
    expect(resolveSiteScope(true, [])).toEqual({ tous: true });
    expect(resolveSiteScope(true, [SITE_A])).toEqual({ tous: true });
    expect(canAccessSite({ tous: true }, SITE_B)).toBe(true);
  });

  it('limits other users to their assigned sites', () => {
    const scope = resolveSiteScope(false, [SITE_A]);
    expect(scope).toEqual({ tous: false, siteIds: [SITE_A] });
    expect(canAccessSite(scope, SITE_A)).toBe(true);
    expect(canAccessSite(scope, SITE_B)).toBe(false);
  });

  it('gives no site to a non-administrator without assignment', () => {
    const scope = resolveSiteScope(false, []);
    expect(scope).toEqual({ tous: false, siteIds: [] });
    expect(canAccessSite(scope, SITE_A)).toBe(false);
  });

  describe('SiteScopeService', () => {
    const getContext = jest.fn<
      Promise<AuthorizationContext | null>,
      [string]
    >();
    const service = new SiteScopeService({
      getContext,
    } as unknown as AuthorizationService);

    beforeEach(() => getContext.mockReset());

    it('reads the scope from the authorization context', async () => {
      getContext.mockResolvedValue(context({ siteIds: [SITE_A] }));
      await expect(service.getScope('u1')).resolves.toEqual({
        tous: false,
        siteIds: [SITE_A],
      });
      await expect(service.canAccessSite('u1', SITE_A)).resolves.toBe(true);
      await expect(service.canAccessSite('u1', SITE_B)).resolves.toBe(false);
    });

    it('returns "all" for an administrator', async () => {
      getContext.mockResolvedValue(context({ isAdmin: true }));
      await expect(service.getScope('u1')).resolves.toEqual({ tous: true });
    });

    it('returns an empty scope for an unknown or deleted user', async () => {
      getContext.mockResolvedValue(null);
      await expect(service.getScope('ghost')).resolves.toEqual({
        tous: false,
        siteIds: [],
      });
    });
  });
});
