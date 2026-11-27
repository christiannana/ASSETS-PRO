import {
  checkRoleDeletion,
  checkRolePermissionsEditable,
  ROLE_GUARD_CODES,
} from './role-guards';

describe('role guards', () => {
  it('never deletes a system role', () => {
    expect(checkRoleDeletion({ systeme: true }, 0)).toMatchObject({
      status: 409,
      code: ROLE_GUARD_CODES.ROLE_SYSTEME,
    });
  });

  it('refuses to delete a role still assigned, with the number of users', () => {
    expect(checkRoleDeletion({ systeme: false }, 3)).toMatchObject({
      status: 409,
      code: ROLE_GUARD_CODES.ROLE_UTILISE,
      message:
        'Impossible de supprimer ce rôle : il est attribué à 3 utilisateur(s).',
      details: { nbUtilisateurs: 3 },
    });
  });

  it('allows deleting an unused custom role', () => {
    expect(checkRoleDeletion({ systeme: false }, 0)).toBeNull();
  });

  it('keeps the permissions of ADMIN read-only', () => {
    expect(checkRolePermissionsEditable({ code: 'ADMIN' })).toMatchObject({
      status: 409,
      code: ROLE_GUARD_CODES.ROLE_ADMIN_NON_MODIFIABLE,
    });
    expect(checkRolePermissionsEditable({ code: 'AUDITEUR' })).toBeNull();
  });
});
