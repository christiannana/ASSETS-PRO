import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ErrorResponseBody } from '../src/common/filters/all-exceptions.filter';
import type { Paginated } from '../src/common/pagination/pagination.util';
import type { AuthTokensResponse } from '../src/modules/auth/auth.service';
import type {
  PermissionResponse,
  RoleResponse,
} from '../src/modules/roles/role.mapper';
import type { UserResponse } from '../src/modules/users/user.mapper';
import {
  API,
  bearer,
  createTestApp,
  expectNoSecrets,
  generatePassword,
  insertSite,
  loginWithPasswordChanged,
  resetAndSeed,
  roleIdByCode,
  uniqueEmail,
} from './utils/security-fixtures';

describe('Utilisateurs, rôles et permissions (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let admin: AuthTokensResponse;
  let adminId: string;
  const bodies: unknown[] = [];

  const http = () => request(app.getHttpServer());
  const errorCode = (response: request.Response): unknown =>
    ((response.body as ErrorResponseBody).details as { code?: unknown })?.code;

  async function createUser(
    roleCodes: string[],
    extra: Record<string, unknown> = {},
  ): Promise<UserResponse & { password: string }> {
    const password = generatePassword();
    const roleIds = await Promise.all(
      roleCodes.map((code) => roleIdByCode(dataSource, code)),
    );
    const response = await http()
      .post(`${API}/users`)
      .set(...bearer(admin))
      .send({
        nom: 'Utilisateur',
        prenom: roleCodes.join('-') || 'Sans rôle',
        email: uniqueEmail('user'),
        motDePasse: password,
        roleIds,
        ...extra,
      })
      .expect(201);
    bodies.push(response.body);
    return { ...(response.body as UserResponse), password };
  }

  /** Account with the given roles and its first password change already done. */
  async function sessionFor(roleCodes: string[]): Promise<{
    user: UserResponse;
    tokens: AuthTokensResponse;
  }> {
    const user = await createUser(roleCodes);
    const { tokens } = await loginWithPasswordChanged(
      app,
      user.email,
      user.password,
    );
    return { user, tokens };
  }

  beforeAll(async () => {
    ({ app, dataSource } = await createTestApp());
    const seeded = await resetAndSeed(dataSource);
    ({ tokens: admin } = await loginWithPasswordChanged(
      app,
      seeded.email,
      seeded.password,
    ));
    const me = await http()
      .get(`${API}/auth/me`)
      .set(...bearer(admin));
    adminId = (me.body as { id: string }).id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('CRUD utilisateurs', () => {
    it('crée un utilisateur avec rôles et sites, changement de mot de passe imposé', async () => {
      const siteId = await insertSite(dataSource, 'DLA01');
      const user = await createUser(['AGENT_INVENTAIRE'], {
        siteIds: [siteId],
        matricule: 'MAT-001',
        telephone: '+237 600 000 000',
      });
      expect(user).toMatchObject({
        nom: 'Utilisateur',
        matricule: 'MAT-001',
        actif: true,
        doitChangerMdp: true,
        tentativesEchec: 0,
        roles: [expect.objectContaining({ code: 'AGENT_INVENTAIRE' })],
        sites: [{ id: siteId, code: 'DLA01', nom: 'Site DLA01' }],
      });
      expect(user.email).toMatch(/@asset-pro\.test$/);
    });

    it('refuse un e-mail déjà utilisé (insensible à la casse)', async () => {
      const existing = await createUser([]);
      const response = await http()
        .post(`${API}/users`)
        .set(...bearer(admin))
        .send({
          nom: 'Doublon',
          prenom: 'Test',
          email: existing.email.toUpperCase(),
          motDePasse: generatePassword(),
        })
        .expect(409);
      expect((response.body as ErrorResponseBody).message).toContain('email');
    });

    it('impose la politique de mot de passe et des références existantes', async () => {
      await http()
        .post(`${API}/users`)
        .set(...bearer(admin))
        .send({
          nom: 'Faible',
          prenom: 'Test',
          email: uniqueEmail('faible'),
          motDePasse: 'motdepasse',
        })
        .expect(400);
      const unknownRole = await http()
        .post(`${API}/users`)
        .set(...bearer(admin))
        .send({
          nom: 'Role',
          prenom: 'Inconnu',
          email: uniqueEmail('role'),
          motDePasse: generatePassword(),
          roleIds: ['00000000-0000-4000-8000-000000000000'],
        })
        .expect(422);
      expect((unknownRole.body as ErrorResponseBody).details).toEqual({
        champ: 'roleIds',
        idsInconnus: ['00000000-0000-4000-8000-000000000000'],
      });
      await http()
        .post(`${API}/users`)
        .set(...bearer(admin))
        .send({
          nom: 'Service',
          prenom: 'Inconnu',
          email: uniqueEmail('service'),
          motDePasse: generatePassword(),
          serviceId: '00000000-0000-4000-8000-000000000000',
        })
        .expect(422);
    });

    it('liste avec pagination, recherche et filtres (rôle, site, service, actif)', async () => {
      const siteId = await insertSite(dataSource, 'YDE01');
      const [{ id: serviceId }] = await dataSource.query<{ id: string }[]>(
        `INSERT INTO services (code, nom) VALUES ('DAF', 'Finances') RETURNING id`,
      );
      const auditor = await createUser(['AUDITEUR'], {
        nom: 'Zoé_100%',
        siteIds: [siteId],
        serviceId,
      });

      const bySearch = await http()
        .get(`${API}/users`)
        .query({ search: 'zoé_100%' })
        .set(...bearer(admin))
        .expect(200);
      const searchPage = bySearch.body as Paginated<UserResponse>;
      expect(searchPage.data.map((u) => u.id)).toEqual([auditor.id]);
      expect(searchPage.meta).toEqual({
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      });

      const filters = [
        { roleId: await roleIdByCode(dataSource, 'AUDITEUR') },
        { siteId },
        { serviceId },
      ];
      for (const filter of filters) {
        const response = await http()
          .get(`${API}/users`)
          .query(filter)
          .set(...bearer(admin))
          .expect(200);
        expect(
          (response.body as Paginated<UserResponse>).data.map((u) => u.id),
        ).toEqual([auditor.id]);
      }

      const paged = await http()
        .get(`${API}/users`)
        .query({ limit: 2, page: 1, sort: 'email:desc', actif: 'true' })
        .set(...bearer(admin))
        .expect(200);
      const page = paged.body as Paginated<UserResponse>;
      expect(page.data).toHaveLength(2);
      expect(page.meta.total).toBeGreaterThan(2);
      expect(page.data[0].email > page.data[1].email).toBe(true);
      bodies.push(page);

      await http()
        .get(`${API}/users`)
        .query({ sort: 'motDePasseHash:asc' })
        .set(...bearer(admin))
        .expect(400);
    });

    it('modifie, supprime logiquement puis restaure un utilisateur', async () => {
      const user = await createUser(['AUDITEUR']);
      const updated = await http()
        .patch(`${API}/users/${user.id}`)
        .set(...bearer(admin))
        .send({ nom: 'Nouveau nom', telephone: '' })
        .expect(200);
      expect(updated.body).toMatchObject({
        nom: 'Nouveau nom',
        telephone: null,
      });

      await http()
        .patch(`${API}/users/${user.id}`)
        .set(...bearer(admin))
        .send({ motDePasse: generatePassword() })
        .expect(400);

      await http()
        .delete(`${API}/users/${user.id}`)
        .set(...bearer(admin))
        .expect(204);
      await http()
        .get(`${API}/users/${user.id}`)
        .set(...bearer(admin))
        .expect(404);
      const withDeleted = await http()
        .get(`${API}/users`)
        .query({ inclureSupprimes: 'true', search: user.email })
        .set(...bearer(admin))
        .expect(200);
      expect(
        (withDeleted.body as Paginated<UserResponse>).data[0].deletedAt,
      ).not.toBeNull();

      const restored = await http()
        .post(`${API}/users/${user.id}/restore`)
        .set(...bearer(admin))
        .expect(200);
      expect((restored.body as UserResponse).deletedAt).toBeNull();
      await http()
        .post(`${API}/users/${user.id}/restore`)
        .set(...bearer(admin))
        .expect(409);
    });

    it('remplace les sites d’un utilisateur', async () => {
      const user = await createUser(['AGENT_INVENTAIRE']);
      const siteId = await insertSite(dataSource, 'GAR01');
      const response = await http()
        .put(`${API}/users/${user.id}/sites`)
        .set(...bearer(admin))
        .send({ siteIds: [siteId] })
        .expect(200);
      expect((response.body as UserResponse).sites).toEqual([
        { id: siteId, code: 'GAR01', nom: 'Site GAR01' },
      ]);
      await http()
        .put(`${API}/users/${user.id}/sites`)
        .set(...bearer(admin))
        .send({ siteIds: ['00000000-0000-4000-8000-000000000000'] })
        .expect(422);
    });
  });

  describe('garde-fous', () => {
    it('empêche de supprimer ou de désactiver son propre compte', async () => {
      const deleted = await http()
        .delete(`${API}/users/${adminId}`)
        .set(...bearer(admin))
        .expect(409);
      expect(errorCode(deleted)).toBe('ACTION_SUR_PROPRE_COMPTE');
      const deactivated = await http()
        .post(`${API}/users/${adminId}/desactiver`)
        .set(...bearer(admin))
        .expect(409);
      expect(errorCode(deactivated)).toBe('ACTION_SUR_PROPRE_COMPTE');
    });

    it('empêche de retirer le rôle ADMIN au dernier administrateur actif', async () => {
      const response = await http()
        .put(`${API}/users/${adminId}/roles`)
        .set(...bearer(admin))
        .send({ roleIds: [await roleIdByCode(dataSource, 'AUDITEUR')] })
        .expect(409);
      expect(errorCode(response)).toBe('DERNIER_ADMINISTRATEUR');

      const second = await createUser(['ADMIN']);
      const demoted = await http()
        .put(`${API}/users/${second.id}/roles`)
        .set(...bearer(admin))
        .send({ roleIds: [await roleIdByCode(dataSource, 'AUDITEUR')] })
        .expect(200);
      expect((demoted.body as UserResponse).roles.map((r) => r.code)).toEqual([
        'AUDITEUR',
      ]);
    });

    it('réserve le rôle ADMIN et les comptes administrateurs aux administrateurs', async () => {
      const createRole = await http()
        .post(`${API}/roles`)
        .set(...bearer(admin))
        .send({ code: 'GESTION_COMPTES', libelle: 'Gestion des comptes' })
        .expect(201);
      const roleId = (createRole.body as RoleResponse).id;
      const permissions = (
        await http()
          .get(`${API}/permissions`)
          .set(...bearer(admin))
      ).body as PermissionResponse[];
      await http()
        .put(`${API}/roles/${roleId}/permissions`)
        .set(...bearer(admin))
        .send({
          permissionIds: permissions
            .filter((p) => ['users:read', 'users:update'].includes(p.code))
            .map((p) => p.id),
        })
        .expect(200);

      const { tokens: manager } = await sessionFor(['GESTION_COMPTES']);
      const target = await createUser(['AUDITEUR']);

      const escalation = await http()
        .put(`${API}/users/${target.id}/roles`)
        .set(...bearer(manager))
        .send({ roleIds: [await roleIdByCode(dataSource, 'ADMIN')] })
        .expect(403);
      expect(errorCode(escalation)).toBe('ADMINISTRATEUR_REQUIS');

      const onAdmin = await http()
        .post(`${API}/users/${adminId}/deverrouiller`)
        .set(...bearer(manager))
        .expect(403);
      expect(errorCode(onAdmin)).toBe('ADMINISTRATEUR_REQUIS');

      await http()
        .put(`${API}/users/${target.id}/roles`)
        .set(...bearer(manager))
        .send({ roleIds: [await roleIdByCode(dataSource, 'AGENT_INVENTAIRE')] })
        .expect(200);
    });
  });

  describe('accès selon le rôle', () => {
    it('accorde ou refuse (403) selon les permissions de chaque rôle', async () => {
      const { tokens: auditor } = await sessionFor(['AUDITEUR']);
      const { tokens: agent } = await sessionFor(['AGENT_INVENTAIRE']);
      const { tokens: manager } = await sessionFor(['GESTIONNAIRE_PATRIMOINE']);

      await http()
        .get(`${API}/users`)
        .set(...bearer(auditor))
        .expect(200);
      await http()
        .get(`${API}/permissions`)
        .set(...bearer(auditor))
        .expect(200);
      const denied = await http()
        .post(`${API}/users`)
        .set(...bearer(auditor))
        .send({
          nom: 'X',
          prenom: 'Y',
          email: uniqueEmail('x'),
          motDePasse: generatePassword(),
        })
        .expect(403);
      expect((denied.body as ErrorResponseBody).details).toEqual({
        code: 'PERMISSION_REFUSEE',
        permissionsRequises: ['users:create'],
      });

      await http()
        .get(`${API}/users`)
        .set(...bearer(agent))
        .expect(403);
      await http()
        .get(`${API}/roles`)
        .set(...bearer(agent))
        .expect(403);

      await http()
        .get(`${API}/roles`)
        .set(...bearer(manager))
        .expect(200);
      await http()
        .post(`${API}/roles`)
        .set(...bearer(manager))
        .send({ code: 'INTERDIT', libelle: 'Interdit' })
        .expect(403);
    });

    it('applique immédiatement un changement de permissions d’un rôle', async () => {
      const role = (
        await http()
          .post(`${API}/roles`)
          .set(...bearer(admin))
          .send({ code: 'LECTEUR_ROLES', libelle: 'Lecteur des rôles' })
          .expect(201)
      ).body as RoleResponse;
      const { tokens } = await sessionFor(['LECTEUR_ROLES']);
      await http()
        .get(`${API}/roles`)
        .set(...bearer(tokens))
        .expect(403);

      const permissions = (
        await http()
          .get(`${API}/permissions`)
          .set(...bearer(admin))
      ).body as PermissionResponse[];
      await http()
        .put(`${API}/roles/${role.id}/permissions`)
        .set(...bearer(admin))
        .send({
          permissionIds: permissions
            .filter((p) => p.code === 'roles:read')
            .map((p) => p.id),
        })
        .expect(200);
      await http()
        .get(`${API}/roles`)
        .set(...bearer(tokens))
        .expect(200);
    });
  });

  describe('CRUD rôles et permissions', () => {
    it('liste les permissions', async () => {
      const response = await http()
        .get(`${API}/permissions`)
        .set(...bearer(admin))
        .expect(200);
      const permissions = response.body as PermissionResponse[];
      expect(permissions).toHaveLength(102);
      expect(permissions[0]).toEqual({
        id: expect.any(String),
        code: expect.stringMatching(/^[a-z0-9-]+:[a-z0-9-]+$/),
        libelle: expect.any(String),
        module: expect.any(String),
      });
    });

    it('crée, consulte, modifie, supprime et restaure un rôle', async () => {
      await http()
        .post(`${API}/roles`)
        .set(...bearer(admin))
        .send({ code: 'minuscules', libelle: 'Invalide' })
        .expect(400);

      const created = await http()
        .post(`${API}/roles`)
        .set(...bearer(admin))
        .send({
          code: 'MAGASINIER',
          libelle: 'Magasinier',
          description: 'Stock',
        })
        .expect(201);
      const role = created.body as RoleResponse;
      expect(role).toMatchObject({
        code: 'MAGASINIER',
        systeme: false,
        permissions: [],
      });

      await http()
        .post(`${API}/roles`)
        .set(...bearer(admin))
        .send({ code: 'MAGASINIER', libelle: 'Doublon' })
        .expect(409);
      await http()
        .patch(`${API}/roles/${role.id}`)
        .set(...bearer(admin))
        .send({ code: 'AUTRE' })
        .expect(400);
      const patched = await http()
        .patch(`${API}/roles/${role.id}`)
        .set(...bearer(admin))
        .send({ libelle: 'Magasinier principal' })
        .expect(200);
      expect((patched.body as RoleResponse).libelle).toBe(
        'Magasinier principal',
      );

      const permissions = (
        await http()
          .get(`${API}/permissions`)
          .set(...bearer(admin))
      ).body as PermissionResponse[];
      const biensRead = permissions.find((p) => p.code === 'biens:read')!;
      await http()
        .put(`${API}/roles/${role.id}/permissions`)
        .set(...bearer(admin))
        .send({ permissionIds: ['00000000-0000-4000-8000-000000000000'] })
        .expect(422);
      const withPermissions = await http()
        .put(`${API}/roles/${role.id}/permissions`)
        .set(...bearer(admin))
        .send({ permissionIds: [biensRead.id] })
        .expect(200);
      expect(
        (withPermissions.body as RoleResponse).permissions?.map((p) => p.code),
      ).toEqual(['biens:read']);

      const holder = await createUser(['MAGASINIER']);
      const inUse = await http()
        .delete(`${API}/roles/${role.id}`)
        .set(...bearer(admin))
        .expect(409);
      expect((inUse.body as ErrorResponseBody).details).toEqual({
        code: 'ROLE_UTILISE',
        nbUtilisateurs: 1,
      });
      await http()
        .put(`${API}/users/${holder.id}/roles`)
        .set(...bearer(admin))
        .send({ roleIds: [] })
        .expect(200);

      await http()
        .delete(`${API}/roles/${role.id}`)
        .set(...bearer(admin))
        .expect(204);
      await http()
        .get(`${API}/roles/${role.id}`)
        .set(...bearer(admin))
        .expect(404);
      await http()
        .post(`${API}/roles/${role.id}/restore`)
        .set(...bearer(admin))
        .expect(200);
      bodies.push(withPermissions.body);
    });

    it('protège les rôles système et les permissions du rôle ADMIN', async () => {
      const adminRoleId = await roleIdByCode(dataSource, 'ADMIN');
      const systemDelete = await http()
        .delete(`${API}/roles/${await roleIdByCode(dataSource, 'AUDITEUR')}`)
        .set(...bearer(admin))
        .expect(409);
      expect(errorCode(systemDelete)).toBe('ROLE_SYSTEME');

      const adminPermissions = await http()
        .put(`${API}/roles/${adminRoleId}/permissions`)
        .set(...bearer(admin))
        .send({ permissionIds: [] })
        .expect(409);
      expect(errorCode(adminPermissions)).toBe('ROLE_ADMIN_NON_MODIFIABLE');

      const detail = await http()
        .get(`${API}/roles/${adminRoleId}`)
        .set(...bearer(admin))
        .expect(200);
      expect((detail.body as RoleResponse).permissions).toHaveLength(102);
    });

    it('liste les rôles avec pagination et recherche', async () => {
      const response = await http()
        .get(`${API}/roles`)
        .query({ search: 'auditeur' })
        .set(...bearer(admin))
        .expect(200);
      const page = response.body as Paginated<RoleResponse>;
      expect(page.data.map((role) => role.code)).toEqual(['AUDITEUR']);
      expect(page.data[0].systeme).toBe(true);
    });
  });

  it('ne renvoie jamais de hash ni de jeton dans les réponses', () => {
    expect(bodies.length).toBeGreaterThan(5);
    for (const body of bodies) {
      expectNoSecrets(body);
    }
  });
});
