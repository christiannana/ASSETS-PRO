import { ROLE_CODES } from '../../roles/role-codes';

export interface RoleWithPermissions {
  code: string;
  permissions: readonly string[];
}

export function hasAdminRole(roles: ReadonlyArray<{ code: string }>): boolean {
  return roles.some((role) => role.code === ROLE_CODES.ADMIN);
}

/**
 * Effective permissions of a user: union of the permissions of all their roles.
 * The ADMIN role always grants every existing permission.
 */
export function resolvePermissions(
  roles: readonly RoleWithPermissions[],
  allPermissionCodes: readonly string[],
): Set<string> {
  if (hasAdminRole(roles)) {
    return new Set(allPermissionCodes);
  }
  return new Set(roles.flatMap((role) => role.permissions));
}

/** True when every required permission is granted (AND semantics). */
export function hasAllPermissions(
  granted: ReadonlySet<string>,
  required: readonly string[],
  isAdmin = false,
): boolean {
  return isAdmin || required.every((permission) => granted.has(permission));
}
