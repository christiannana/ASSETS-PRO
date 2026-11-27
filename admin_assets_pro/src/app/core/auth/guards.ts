import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStore } from './session-store';

export const authGuard: CanActivateFn = (_route, state) => {
  const session = inject(SessionStore);
  if (session.authenticated()) {
    return true;
  }
  return inject(Router).createUrlTree(['/connexion'], {
    queryParams: { returnUrl: state.url },
  });
};

export const passwordGuard: CanActivateFn = (_route, state) => {
  const session = inject(SessionStore);
  if (!session.mustChangePassword() || state.url.startsWith('/compte/mot-de-passe')) {
    return true;
  }
  return inject(Router).createUrlTree(['/compte/mot-de-passe']);
};

export function permissionGuard(...required: string[]): CanActivateFn {
  return () => {
    const session = inject(SessionStore);
    if (session.hasEvery(...required)) {
      return true;
    }
    return inject(Router).createUrlTree(['/interdit']);
  };
}

/** Au moins une des permissions suffit (menu « Import / export », etc.). */
export function anyPermissionGuard(...required: string[]): CanActivateFn {
  return () => {
    const session = inject(SessionStore);
    if (session.hasSome(...required)) {
      return true;
    }
    return inject(Router).createUrlTree(['/interdit']);
  };
}

/** Accepts only an in-app path, so a return URL cannot leave the application. */
export function safeReturnUrl(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return '/';
  }
  return value;
}
