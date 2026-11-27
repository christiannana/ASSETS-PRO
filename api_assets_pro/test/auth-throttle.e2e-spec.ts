import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { ErrorResponseBody } from '../src/common/filters/all-exceptions.filter';
import {
  API,
  bearer,
  createTestApp,
  generatePassword,
  login,
  resetAndSeed,
  uniqueEmail,
} from './utils/security-fixtures';

const AUTH_LIMIT = 3;

describe('Limitation de débit des routes /auth (e2e)', () => {
  let app: INestApplication<App>;
  const previousAuthLimit = process.env.THROTTLE_AUTH_LIMIT;

  beforeAll(async () => {
    // Must be set before AppModule (and thus the configuration) is loaded.
    process.env.THROTTLE_AUTH_LIMIT = String(AUTH_LIMIT);
    const testApp = await createTestApp();
    app = testApp.app;
    const admin = await resetAndSeed(testApp.dataSource);
    const tokens = await login(app, admin.email, admin.password);
    await request(app.getHttpServer())
      .get(`${API}/auth/me`)
      .set(...bearer(tokens))
      .expect(200);
  });

  afterAll(async () => {
    process.env.THROTTLE_AUTH_LIMIT = previousAuthLimit;
    await app.close();
  });

  it('renvoie 429 avec un message en français au-delà de la limite stricte', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post(`${API}/auth/forgot-password`)
        .send({ email: uniqueEmail('limite') });

    for (let index = 0; index < AUTH_LIMIT; index += 1) {
      await attempt().expect(200);
    }
    const limited = await attempt().expect(429);
    const body = limited.body as ErrorResponseBody;
    expect(body.statusCode).toBe(429);
    expect(body.message).toMatch(/^Trop de requêtes/);
  });

  it('ne limite pas les autres routes au seuil strict de /auth', async () => {
    for (let index = 0; index < AUTH_LIMIT + 2; index += 1) {
      await request(app.getHttpServer()).get('/api/health').expect(200);
    }
    await request(app.getHttpServer())
      .post(`${API}/auth/login`)
      .send({ email: uniqueEmail('x'), motDePasse: generatePassword() })
      .expect(401);
  });
});
