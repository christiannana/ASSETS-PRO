import {
  hasAdminRole,
  hasAllPermissions,
  resolvePermissions,
} from './permission-resolver';

const ALL = ['biens:read', 'biens:create', 'users:read', 'audit:read'];

describe('permission resolver', () => {
  it('returns the union of the permissions of every role', () => {
    const permissions = resolvePermissions(
      [
        { code: 'AGENT_INVENTAIRE', permissions: ['biens:read'] },
        { code: 'AUDITEUR', permissions: ['biens:read', 'audit:read'] },
      ],
      ALL,
    );
    expect([...permissions].sort()).toEqual(['audit:read', 'biens:read']);
  });

  it('returns no permission for a user without role', () => {
    expect(resolvePermissions([], ALL).size).toBe(0);
  });

  it('grants every permission to the ADMIN role, whatever its assignments', () => {
    const permissions = resolvePermissions(
      [{ code: 'ADMIN', permissions: [] }],
      ALL,
    );
    expect([...permissions].sort()).toEqual([...ALL].sort());
    expect(hasAdminRole([{ code: 'ADMIN' }])).toBe(true);
    expect(hasAdminRole([{ code: 'AUDITEUR' }])).toBe(false);
  });

  it('requires every listed permission (AND semantics)', () => {
    const granted = new Set(['biens:read', 'biens:create']);
    expect(hasAllPermissions(granted, ['biens:read'])).toBe(true);
    expect(hasAllPermissions(granted, ['biens:read', 'biens:create'])).toBe(
      true,
    );
    expect(hasAllPermissions(granted, ['biens:read', 'biens:delete'])).toBe(
      false,
    );
    expect(hasAllPermissions(new Set(), ['users:delete'], true)).toBe(true);
  });
});
