import { Injectable } from '@nestjs/common';
import { AuthorizationService } from './authorization.service';

/** Sites a user may see: all of them for an administrator, otherwise those of `users_sites`. */
export type SiteScope =
  { tous: true } | { tous: false; siteIds: readonly string[] };

export function resolveSiteScope(
  isAdmin: boolean,
  siteIds: readonly string[],
): SiteScope {
  return isAdmin ? { tous: true } : { tous: false, siteIds: [...siteIds] };
}

export function canAccessSite(scope: SiteScope, siteId: string): boolean {
  return scope.tous || scope.siteIds.includes(siteId);
}

@Injectable()
export class SiteScopeService {
  constructor(private readonly authorization: AuthorizationService) {}

  /** Scope of a user; a missing or deleted user gets an empty scope. */
  async getScope(userId: string): Promise<SiteScope> {
    const context = await this.authorization.getContext(userId);
    if (!context) {
      return { tous: false, siteIds: [] };
    }
    return resolveSiteScope(context.isAdmin, context.siteIds);
  }

  async canAccessSite(userId: string, siteId: string): Promise<boolean> {
    return canAccessSite(await this.getScope(userId), siteId);
  }
}
