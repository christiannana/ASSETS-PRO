import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStore } from '../auth/session-store';
import { NAVIGATION, visibleNavigation } from './navigation';

/**
 * Le tableau de bord exige `biens:read`. Sans ce droit, on envoie vers la première
 * route autorisée et livrée, ou vers la page d'accès refusé s'il n'y en a aucune.
 */
export const homeGuard: CanActivateFn = () => {
  const session = inject(SessionStore);
  const router = inject(Router);
  if (session.has('biens:read')) {
    return true;
  }
  const first = visibleNavigation(NAVIGATION, (permission) => session.has(permission))
    .flatMap((group) => group.items)
    .find((item) => item.route !== '/');
  return router.createUrlTree([first?.route ?? '/interdit']);
};
