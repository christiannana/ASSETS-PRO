import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ErrorResponseBody } from '../src/common/filters/all-exceptions.filter';
import type {
  AuthTokensResponse,
  MeResponse,
} from '../src/modules/auth/auth.service';
import { PASSWORD_POLICY_MESSAGE } from '../src/modules/auth/password/password-policy';
import {
  API,
  bearer,
  CapturingMailService,
  createTestApp,
  expectNoSecrets,
  extractResetToken,
  generatePassword,
  login,
  loginWithPasswordChanged,
  resetAndSeed,
  roleIdByCode,
  uniqueEmail,
} from './utils/security-fixtures';

const GENERIC_LOGIN_ERROR =
  'Identifiants invalides ou compte temporairement verrouillé.';

describe('Authentification (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let mail: CapturingMailService;
  let adminTokens: AuthTokensResponse;
  const bodies: unknown[] = [];

  const http = () => request(app.getHttpServer());

  /** Creates an AGENT_INVENTAIRE account through the API; returns its credentials. */
  async function createAgent(): Promise<{
    id: string;
    email: string;
    password: string;
  }> {
    const email = uniqueEmail('agent');
    const password = generatePassword();
    const response = await http()
      .post(`${API}/users`)
      .set(...bearer(adminTokens))
      .send({
        nom: 'Agent',
        prenom: 'Test',
        email,
        motDePasse: password,
        roleIds: [await roleIdByCode(dataSource, 'AGENT_INVENTAIRE')],
      })
      .expect(201);
    bodies.push(response.body);
    return { id: (response.body as { id: string }).id, email, password };
  }

  async function userRow(id: string): Promise<{
    tentatives_echec: number;
    verrouille_jusqu_a: Date | null;
    doit_changer_mdp: boolean;
  }> {
    const rows = await dataSource.query<
      {
        tentatives_echec: number;
        verrouille_jusqu_a: Date | null;
        doit_changer_mdp: boolean;
      }[]
    >(
      'SELECT tentatives_echec, verrouille_jusqu_a, doit_changer_mdp FROM users WHERE id = $1',
      [id],
    );
    return rows[0];
  }

  beforeAll(async () => {
    ({ app, dataSource, mail } = await createTestApp());
    const admin = await resetAndSeed(dataSource);
    ({ tokens: adminTokens } = await loginWithPasswordChanged(
      app,
      admin.email,
      admin.password,
    ));
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/login', () => {
    it('renvoie un access token, un refresh token et leurs durées dans le corps JSON', async () => {
      const agent = await createAgent();
      const response = await http()
        .post(`${API}/auth/login`)
        .send({ email: agent.email.toUpperCase(), motDePasse: agent.password })
        .expect(200);

      const body = response.body as AuthTokensResponse;
      expect(body).toEqual({
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
        tokenType: 'Bearer',
        expiresIn: 900,
        refreshExpiresIn: 604800,
        doitChangerMdp: true,
      });
      expect(response.headers['set-cookie']).toBeUndefined();
      bodies.push(body);
    });

    it('renvoie le même message générique pour un e-mail inconnu et un mauvais mot de passe', async () => {
      const agent = await createAgent();
      const unknown = await http()
        .post(`${API}/auth/login`)
        .send({ email: uniqueEmail('inconnu'), motDePasse: generatePassword() })
        .expect(401);
      const wrong = await http()
        .post(`${API}/auth/login`)
        .send({ email: agent.email, motDePasse: generatePassword() })
        .expect(401);

      const unknownBody = unknown.body as ErrorResponseBody;
      const wrongBody = wrong.body as ErrorResponseBody;
      expect(unknownBody.message).toBe(GENERIC_LOGIN_ERROR);
      expect(wrongBody.message).toBe(GENERIC_LOGIN_ERROR);
      expect(unknownBody.details).toEqual(wrongBody.details);
    });

    it('valide le corps de la requête en français', async () => {
      const response = await http()
        .post(`${API}/auth/login`)
        .send({ email: 'pas-un-email' })
        .expect(400);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Les données envoyées sont invalides.');
      expect(JSON.stringify(body.details)).toContain('adresse e-mail valide');
    });
  });

  describe('verrouillage', () => {
    it('verrouille le compte après 5 échecs consécutifs, même avec le bon mot de passe ensuite', async () => {
      const agent = await createAgent();
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        await http()
          .post(`${API}/auth/login`)
          .send({ email: agent.email, motDePasse: generatePassword() })
          .expect(401);
      }
      const locked = await userRow(agent.id);
      expect(locked.tentatives_echec).toBe(5);
      const lockMinutes =
        (new Date(locked.verrouille_jusqu_a as Date).getTime() - Date.now()) /
        60_000;
      expect(lockMinutes).toBeGreaterThan(14);
      expect(lockMinutes).toBeLessThanOrEqual(15);

      const refused = await http()
        .post(`${API}/auth/login`)
        .send({ email: agent.email, motDePasse: agent.password })
        .expect(401);
      expect((refused.body as ErrorResponseBody).message).toBe(
        GENERIC_LOGIN_ERROR,
      );

      await http()
        .post(`${API}/users/${agent.id}/deverrouiller`)
        .set(...bearer(adminTokens))
        .expect(200);
      await login(app, agent.email, agent.password);
    });

    it('remet le compteur à zéro après une connexion réussie', async () => {
      const agent = await createAgent();
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        await http()
          .post(`${API}/auth/login`)
          .send({ email: agent.email, motDePasse: generatePassword() })
          .expect(401);
      }
      expect((await userRow(agent.id)).tentatives_echec).toBe(3);
      await login(app, agent.email, agent.password);
      expect(await userRow(agent.id)).toMatchObject({
        tentatives_echec: 0,
        verrouille_jusqu_a: null,
      });
    });
  });

  describe('POST /auth/refresh', () => {
    it('fait tourner le refresh token à chaque usage', async () => {
      const agent = await createAgent();
      const first = await login(app, agent.email, agent.password);
      const response = await http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: first.refreshToken })
        .expect(200);
      const second = response.body as AuthTokensResponse;
      expect(second.refreshToken).not.toBe(first.refreshToken);
      expect(second.accessToken).not.toBe(first.accessToken);
      bodies.push(second);

      const rows = await dataSource.query<
        { revoked_at: Date | null; remplace_par_id: string | null }[]
      >(
        `SELECT revoked_at, remplace_par_id FROM refresh_tokens
          WHERE user_id = $1 ORDER BY created_at`,
        [agent.id],
      );
      expect(rows).toHaveLength(2);
      expect(rows[0].revoked_at).not.toBeNull();
      expect(rows[0].remplace_par_id).not.toBeNull();
      expect(rows[1].revoked_at).toBeNull();
    });

    it('révoque toutes les sessions si un jeton déjà révoqué est présenté', async () => {
      const agent = await createAgent();
      const first = await login(app, agent.email, agent.password);
      const otherDevice = await login(app, agent.email, agent.password);
      const rotated = (
        await http()
          .post(`${API}/auth/refresh`)
          .send({ refreshToken: first.refreshToken })
          .expect(200)
      ).body as AuthTokensResponse;

      const reuse = await http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: first.refreshToken })
        .expect(401);
      expect((reuse.body as ErrorResponseBody).details).toEqual({
        code: 'SESSION_INVALIDE',
      });

      for (const token of [rotated.refreshToken, otherDevice.refreshToken]) {
        await http()
          .post(`${API}/auth/refresh`)
          .send({ refreshToken: token })
          .expect(401);
      }
      const [{ active }] = await dataSource.query<{ active: number }[]>(
        `SELECT count(*)::int AS active FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NULL`,
        [agent.id],
      );
      expect(active).toBe(0);
    });

    it('refuse un jeton forgé ou un access token utilisé comme refresh token', async () => {
      const agent = await createAgent();
      const tokens = await login(app, agent.email, agent.password);
      await http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: 'forge.jeton.invalide' })
        .expect(401);
      await http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: tokens.accessToken })
        .expect(401);
    });
  });

  describe('POST /auth/logout', () => {
    it('révoque le refresh token fourni', async () => {
      const agent = await createAgent();
      const tokens = await login(app, agent.email, agent.password);
      await http()
        .post(`${API}/auth/logout`)
        .send({ refreshToken: tokens.refreshToken })
        .expect(204);
      await http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: tokens.refreshToken })
        .expect(401);
      await http()
        .post(`${API}/auth/logout`)
        .send({ refreshToken: 'inconnu' })
        .expect(401);
    });
  });

  describe('GET /auth/me', () => {
    it('renvoie l’utilisateur, ses rôles, ses permissions et ses sites accessibles', async () => {
      const response = await http()
        .get(`${API}/auth/me`)
        .set(...bearer(adminTokens))
        .expect(200);
      const me = response.body as MeResponse;
      expect(me.roles.map((role) => role.code)).toEqual(['ADMIN']);
      expect(me.permissions).toContain('users:create');
      expect(me.permissions).toEqual([...me.permissions].sort());
      expect(me.sitesAccessibles).toEqual({ tous: true, sites: [] });
      expect(me.doitChangerMdp).toBe(false);
      bodies.push(me);
    });

    it('exige un access token valide', async () => {
      const missing = await http().get(`${API}/auth/me`).expect(401);
      expect((missing.body as ErrorResponseBody).details).toEqual({
        code: 'AUTHENTIFICATION_REQUISE',
      });
      const invalid = await http()
        .get(`${API}/auth/me`)
        .set('Authorization', 'Bearer jeton.invalide')
        .expect(401);
      expect((invalid.body as ErrorResponseBody).details).toEqual({
        code: 'JETON_INVALIDE',
      });
    });
  });

  describe('changement de mot de passe obligatoire', () => {
    it('limite le compte à /auth/me, /auth/change-password et /auth/logout', async () => {
      const agent = await createAgent();
      const tokens = await login(app, agent.email, agent.password);
      expect(tokens.doitChangerMdp).toBe(true);

      const blocked = await http()
        .get(`${API}/users`)
        .set(...bearer(tokens))
        .expect(403);
      expect((blocked.body as ErrorResponseBody).details).toEqual({
        code: 'CHANGEMENT_MOT_DE_PASSE_REQUIS',
      });
      await http()
        .get(`${API}/auth/me`)
        .set(...bearer(tokens))
        .expect(200);

      const wrongOld = await http()
        .post(`${API}/auth/change-password`)
        .set(...bearer(tokens))
        .send({
          ancienMotDePasse: generatePassword(),
          nouveauMotDePasse: generatePassword(),
        })
        .expect(400);
      expect((wrongOld.body as ErrorResponseBody).message).toBe(
        "L'ancien mot de passe est incorrect.",
      );

      const weak = await http()
        .post(`${API}/auth/change-password`)
        .set(...bearer(tokens))
        .send({ ancienMotDePasse: agent.password, nouveauMotDePasse: 'faible' })
        .expect(400);
      expect(
        JSON.stringify((weak.body as ErrorResponseBody).details),
      ).toContain(PASSWORD_POLICY_MESSAGE);

      await http()
        .post(`${API}/auth/change-password`)
        .set(...bearer(tokens))
        .send({
          ancienMotDePasse: agent.password,
          nouveauMotDePasse: agent.password,
        })
        .expect(400);

      await http()
        .post(`${API}/auth/change-password`)
        .set(...bearer(tokens))
        .send({
          ancienMotDePasse: agent.password,
          nouveauMotDePasse: generatePassword(),
        })
        .expect(200);
      expect((await userRow(agent.id)).doit_changer_mdp).toBe(false);

      const nowForbidden = await http()
        .get(`${API}/users`)
        .set(...bearer(tokens))
        .expect(403);
      expect((nowForbidden.body as ErrorResponseBody).details).toMatchObject({
        code: 'PERMISSION_REFUSEE',
      });
    });

    it('révoque les autres sessions mais conserve la session courante', async () => {
      const agent = await createAgent();
      const current = await login(app, agent.email, agent.password);
      const other = await login(app, agent.email, agent.password);
      await http()
        .post(`${API}/auth/change-password`)
        .set(...bearer(current))
        .send({
          ancienMotDePasse: agent.password,
          nouveauMotDePasse: generatePassword(),
        })
        .expect(200);

      const rotated = (
        await http()
          .post(`${API}/auth/refresh`)
          .send({ refreshToken: current.refreshToken })
          .expect(200)
      ).body as AuthTokensResponse;

      // A revoked token presented again counts as a reuse: every session is closed.
      await http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: other.refreshToken })
        .expect(401);
      await http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: rotated.refreshToken })
        .expect(401);
    });
  });

  describe('mot de passe oublié', () => {
    const accepted =
      "Si un compte actif correspond à cette adresse, un e-mail de réinitialisation vient d'être envoyé.";

    it('répond le même message que l’e-mail existe ou non', async () => {
      const agent = await createAgent();
      const unknown = await http()
        .post(`${API}/auth/forgot-password`)
        .send({ email: uniqueEmail('inconnu') })
        .expect(200);
      const known = await http()
        .post(`${API}/auth/forgot-password`)
        .send({ email: agent.email })
        .expect(200);
      expect(unknown.body).toEqual({ message: accepted });
      expect(known.body).toEqual({ message: accepted });
    });

    it('déroule le flux complet : jeton à usage unique, invalidation des précédents, révocation des sessions', async () => {
      const agent = await createAgent();
      const session = await login(app, agent.email, agent.password);

      let sentBefore = mail.sent.length;
      await http()
        .post(`${API}/auth/forgot-password`)
        .send({ email: agent.email })
        .expect(200);
      const firstToken = extractResetToken(
        await mail.waitForMail(agent.email, sentBefore),
      );

      sentBefore = mail.sent.length;
      await http()
        .post(`${API}/auth/forgot-password`)
        .send({ email: agent.email })
        .expect(200);
      const secondMail = await mail.waitForMail(agent.email, sentBefore);
      expect(secondMail.text).toContain(
        'http://localhost:4200/reinitialiser-mot-de-passe?token=',
      );
      const secondToken = extractResetToken(secondMail);

      const [{ stored }] = await dataSource.query<{ stored: number }[]>(
        `SELECT count(*)::int AS stored FROM jetons_reinitialisation WHERE token_hash IN ($1, $2)`,
        [firstToken, secondToken],
      );
      expect(stored).toBe(0);
      const tokenRows = await dataSource.query<{ superseded: boolean }[]>(
        `SELECT expires_at = created_at AS superseded FROM jetons_reinitialisation
          WHERE user_id = $1 ORDER BY created_at`,
        [agent.id],
      );
      expect(tokenRows).toEqual([{ superseded: true }, { superseded: false }]);

      const newPassword = generatePassword();
      const outdated = await http()
        .post(`${API}/auth/reset-password`)
        .send({ token: firstToken, nouveauMotDePasse: newPassword })
        .expect(400);
      expect((outdated.body as ErrorResponseBody).message).toBe(
        'Le lien de réinitialisation est invalide ou a expiré.',
      );

      await http()
        .post(`${API}/auth/reset-password`)
        .send({ token: secondToken, nouveauMotDePasse: newPassword })
        .expect(200);
      await http()
        .post(`${API}/auth/reset-password`)
        .send({ token: secondToken, nouveauMotDePasse: generatePassword() })
        .expect(400);

      await http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: session.refreshToken })
        .expect(401);
      await http()
        .post(`${API}/auth/login`)
        .send({ email: agent.email, motDePasse: agent.password })
        .expect(401);
      const tokens = await login(app, agent.email, newPassword);
      expect(tokens.doitChangerMdp).toBe(false);
    });

    it('refuse un jeton expiré', async () => {
      const agent = await createAgent();
      const sentBefore = mail.sent.length;
      await http()
        .post(`${API}/auth/forgot-password`)
        .send({ email: agent.email })
        .expect(200);
      const token = extractResetToken(
        await mail.waitForMail(agent.email, sentBefore),
      );
      await dataSource.query(
        `UPDATE jetons_reinitialisation SET expires_at = now() - interval '1 minute' WHERE user_id = $1`,
        [agent.id],
      );
      await http()
        .post(`${API}/auth/reset-password`)
        .send({ token, nouveauMotDePasse: generatePassword() })
        .expect(400);
    });

    it('applique la politique de mot de passe à la réinitialisation', async () => {
      const response = await http()
        .post(`${API}/auth/reset-password`)
        .send({ token: 'abc', nouveauMotDePasse: 'court' })
        .expect(400);
      expect(
        JSON.stringify((response.body as ErrorResponseBody).details),
      ).toContain(PASSWORD_POLICY_MESSAGE);
    });
  });

  describe('compte désactivé', () => {
    it('ne peut ni se connecter, ni rafraîchir, ni utiliser son access token', async () => {
      const agent = await createAgent();
      const tokens = await login(app, agent.email, agent.password);

      await http()
        .post(`${API}/users/${agent.id}/desactiver`)
        .set(...bearer(adminTokens))
        .expect(200);

      const loginResponse = await http()
        .post(`${API}/auth/login`)
        .send({ email: agent.email, motDePasse: agent.password })
        .expect(401);
      expect((loginResponse.body as ErrorResponseBody).message).toBe(
        GENERIC_LOGIN_ERROR,
      );
      await http()
        .post(`${API}/auth/refresh`)
        .send({ refreshToken: tokens.refreshToken })
        .expect(401);
      const meResponse = await http()
        .get(`${API}/auth/me`)
        .set(...bearer(tokens))
        .expect(401);
      expect((meResponse.body as ErrorResponseBody).details).toEqual({
        code: 'SESSION_INVALIDE',
      });

      const sentBefore = mail.sent.length;
      await http()
        .post(`${API}/auth/forgot-password`)
        .send({ email: agent.email })
        .expect(200);
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(
        mail.sent.slice(sentBefore).some((m) => m.to === agent.email),
      ).toBe(false);

      await http()
        .post(`${API}/users/${agent.id}/activer`)
        .set(...bearer(adminTokens))
        .expect(200);
      await login(app, agent.email, agent.password);
    });
  });

  it('ne renvoie jamais de hash ni de jeton haché dans les réponses', () => {
    expect(bodies.length).toBeGreaterThan(5);
    for (const body of bodies) {
      expectNoSecrets(body);
    }
  });
});
