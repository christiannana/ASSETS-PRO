import { HttpStatus } from '@nestjs/common';
import { GuardViolation } from '../../common/errors/guard-violation';
import { ROLE_CODES } from './role-codes';

export const ROLE_GUARD_CODES = {
  ROLE_SYSTEME: 'ROLE_SYSTEME',
  ROLE_UTILISE: 'ROLE_UTILISE',
  ROLE_ADMIN_NON_MODIFIABLE: 'ROLE_ADMIN_NON_MODIFIABLE',
} as const;

/** A system role can never be deleted; another role only once no active account holds it. */
export function checkRoleDeletion(
  role: { systeme: boolean },
  assignedUsers: number,
): GuardViolation | null {
  if (role.systeme) {
    return {
      status: HttpStatus.CONFLICT,
      code: ROLE_GUARD_CODES.ROLE_SYSTEME,
      message: 'Un rôle système ne peut pas être supprimé.',
    };
  }
  if (assignedUsers > 0) {
    return {
      status: HttpStatus.CONFLICT,
      code: ROLE_GUARD_CODES.ROLE_UTILISE,
      message: `Impossible de supprimer ce rôle : il est attribué à ${assignedUsers} utilisateur(s).`,
      details: { nbUtilisateurs: assignedUsers },
    };
  }
  return null;
}

/** The ADMIN role always holds every permission: its permission set cannot be edited. */
export function checkRolePermissionsEditable(role: {
  code: string;
}): GuardViolation | null {
  if (role.code !== ROLE_CODES.ADMIN) {
    return null;
  }
  return {
    status: HttpStatus.CONFLICT,
    code: ROLE_GUARD_CODES.ROLE_ADMIN_NON_MODIFIABLE,
    message:
      'Le rôle ADMIN dispose toujours de toutes les permissions : elles ne peuvent pas être modifiées.',
  };
}
