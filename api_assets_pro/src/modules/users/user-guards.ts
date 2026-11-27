import { HttpStatus } from '@nestjs/common';
import { GuardViolation } from '../../common/errors/guard-violation';

export const USER_GUARD_CODES = {
  ACTION_SUR_PROPRE_COMPTE: 'ACTION_SUR_PROPRE_COMPTE',
  ADMINISTRATEUR_REQUIS: 'ADMINISTRATEUR_REQUIS',
  DERNIER_ADMINISTRATEUR: 'DERNIER_ADMINISTRATEUR',
} as const;

export type SelfRestrictedAction = 'supprimer' | 'desactiver';

/** A user can neither delete nor deactivate their own account. */
export function checkSelfAction(
  actorId: string,
  targetId: string,
  action: SelfRestrictedAction,
): GuardViolation | null {
  if (actorId !== targetId) {
    return null;
  }
  return {
    status: HttpStatus.CONFLICT,
    code: USER_GUARD_CODES.ACTION_SUR_PROPRE_COMPTE,
    message:
      action === 'supprimer'
        ? 'Vous ne pouvez pas supprimer votre propre compte.'
        : 'Vous ne pouvez pas désactiver votre propre compte.',
  };
}

/**
 * Only an administrator may modify an administrator account or grant / remove the ADMIN
 * role (prevents privilege escalation through `users:update`).
 */
export function checkAdminManagement(
  actorIsAdmin: boolean,
  targetIsAdmin: boolean,
  changesAdminRole = false,
): GuardViolation | null {
  if (actorIsAdmin || (!targetIsAdmin && !changesAdminRole)) {
    return null;
  }
  return {
    status: HttpStatus.FORBIDDEN,
    code: USER_GUARD_CODES.ADMINISTRATEUR_REQUIS,
    message:
      'Seul un administrateur peut modifier un compte administrateur ou attribuer le rôle ADMIN.',
  };
}

/** The last active administrator can lose neither the ADMIN role nor their access. */
export function checkLastActiveAdmin(
  targetIsActiveAdmin: boolean,
  losesAdminAccess: boolean,
  otherActiveAdmins: number,
): GuardViolation | null {
  if (!targetIsActiveAdmin || !losesAdminAccess || otherActiveAdmins > 0) {
    return null;
  }
  return {
    status: HttpStatus.CONFLICT,
    code: USER_GUARD_CODES.DERNIER_ADMINISTRATEUR,
    message:
      'Opération refusée : ce compte est le dernier administrateur actif.',
  };
}
