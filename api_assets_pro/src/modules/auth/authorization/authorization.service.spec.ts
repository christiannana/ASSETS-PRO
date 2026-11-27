import { DataSource } from 'typeorm';
import { AuthorizationService } from './authorization.service';

const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function buildDataSource(options: { roles: Array<[string, string | null]> }) {
  const query = jest.fn((sql: string) => {
    if (sql.includes('FROM users WHERE')) {
      return Promise.resolve([{ actif: true, doit_changer_mdp: false }]);
    }
    if (sql.includes('FROM users_roles')) {
      return Promise.resolve(
        options.roles.map(([roleCode, permissionCode]) => ({
          role_id: `id-${roleCode}`,
          role_code: roleCode,
          role_libelle: roleCode,
          permission_code: permissionCode,
        })),
      );
    }
    if (sql.includes('FROM permissions')) {
      return Promise.resolve([
        { code: 'biens:read' },
        { code: 'users:delete' },
      ]);
    }
    if (sql.includes('FROM users_sites')) {
      return Promise.resolve([{ id: 'site-1' }]);
    }
    return Promise.resolve([]);
  });
  return { query, dataSource: { query } as unknown as DataSource };
}

describe('AuthorizationService', () => {
  it('builds the union of the permissions of all roles', async () => {
    const { dataSource } = buildDataSource({
      roles: [
        ['AGENT_INVENTAIRE', 'biens:read'],
        ['AGENT_INVENTAIRE', 'campagnes-inventaire:scanner'],
        ['AUDITEUR', 'biens:read'],
        ['AUDITEUR', 'audit:read'],
      ],
    });
    const context = await new AuthorizationService(dataSource).getContext(USER);
    expect(context?.isAdmin).toBe(false);
    expect([...(context?.permissions ?? [])].sort()).toEqual([
      'audit:read',
      'biens:read',
      'campagnes-inventaire:scanner',
    ]);
    expect(context?.roles.map((role) => role.code)).toEqual([
      'AGENT_INVENTAIRE',
      'AUDITEUR',
    ]);
    expect(context?.siteIds).toEqual(['site-1']);
  });

  it('grants every existing permission to an administrator', async () => {
    const { dataSource } = buildDataSource({ roles: [['ADMIN', null]] });
    const context = await new AuthorizationService(dataSource).getContext(USER);
    expect(context?.isAdmin).toBe(true);
    expect([...(context?.permissions ?? [])].sort()).toEqual([
      'biens:read',
      'users:delete',
    ]);
  });

  it('returns null for a missing or deleted user', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new AuthorizationService({
      query,
    } as unknown as DataSource);
    await expect(service.getContext(USER)).resolves.toBeNull();
  });

  it('caches the context and reloads it after invalidation', async () => {
    const { dataSource, query } = buildDataSource({
      roles: [['AUDITEUR', 'audit:read']],
    });
    const service = new AuthorizationService(dataSource);

    await service.getContext(USER);
    const callsAfterFirstLoad = query.mock.calls.length;
    await service.getContext(USER);
    expect(query.mock.calls.length).toBe(callsAfterFirstLoad);

    service.invalidateUser(USER);
    await service.getContext(USER);
    expect(query.mock.calls.length).toBe(callsAfterFirstLoad * 2);

    service.invalidateAll();
    await service.getContext(USER);
    expect(query.mock.calls.length).toBe(callsAfterFirstLoad * 3);
  });

  it('expires cached entries after 60 seconds', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-25T10:00:00Z') });
    try {
      const { dataSource, query } = buildDataSource({
        roles: [['AUDITEUR', 'audit:read']],
      });
      const service = new AuthorizationService(dataSource);
      await service.getContext(USER);
      const calls = query.mock.calls.length;

      jest.setSystemTime(new Date('2026-11-25T10:00:59Z'));
      await service.getContext(USER);
      expect(query.mock.calls.length).toBe(calls);

      jest.setSystemTime(new Date('2026-11-25T10:01:01Z'));
      await service.getContext(USER);
      expect(query.mock.calls.length).toBe(calls * 2);
    } finally {
      jest.useRealTimers();
    }
  });
});
