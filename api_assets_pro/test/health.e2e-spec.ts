import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { ErrorResponseBody } from '../src/common/filters/all-exceptions.filter';

describe('Santé et socle HTTP (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const nestApp = moduleRef.createNestApplication<NestExpressApplication>({
      bufferLogs: true,
    });
    configureApp(nestApp);
    await nestApp.init();
    app = nestApp;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /api/health', () => {
    it('répond 200 lorsque la base de données est joignable', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/health')
        .expect(200);

      expect(response.body).toEqual({
        status: 'ok',
        info: { database: { status: 'up' } },
        error: {},
        details: { database: { status: 'up' } },
      });
    });

    it('n’est pas exposée sous le préfixe /api/v1', async () => {
      await request(app.getHttpServer()).get('/api/v1/api/health').expect(404);
      await request(app.getHttpServer()).get('/api/v1/health').expect(404);
    });

    it('renvoie un identifiant de requête et les en-têtes de sécurité', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/health')
        .expect(200);

      expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-powered-by']).toBeUndefined();
    });

    it('réutilise l’identifiant de requête fourni par le client', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/health')
        .set('X-Request-Id', 'client-trace-0001')
        .expect(200);

      expect(response.headers['x-request-id']).toBe('client-trace-0001');
    });
  });

  describe('format des erreurs', () => {
    it('renvoie une 404 au format uniforme pour une route inconnue', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/route-inconnue')
        .set('X-Request-Id', 'client-trace-0002')
        .expect(404);

      expect(response.body as ErrorResponseBody).toEqual({
        statusCode: 404,
        error: 'Ressource introuvable',
        message: 'Route introuvable : GET /api/v1/route-inconnue',
        path: '/api/v1/route-inconnue',
        timestamp: expect.any(String),
        requestId: 'client-trace-0002',
      });
    });

    it('renvoie une 400 en français pour un JSON mal formé', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/route-inconnue')
        .set('Content-Type', 'application/json')
        .send('{"nom": ')
        .expect(400);

      const body = response.body as ErrorResponseBody;
      expect(body.error).toBe('Requête invalide');
      expect(body.message).toBe(
        "Le corps de la requête n'est pas un JSON valide.",
      );
      expect(body.requestId).toBe(response.headers['x-request-id']);
    });

    it('renvoie une 413 pour un corps trop volumineux', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/route-inconnue')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify({ donnees: 'x'.repeat(1024 * 1024 + 10) }))
        .expect(413);

      expect((response.body as ErrorResponseBody).message).toBe(
        'Le contenu envoyé est trop volumineux.',
      );
    });
  });

  describe('CORS', () => {
    it('autorise une origine configurée', async () => {
      const response = await request(app.getHttpServer())
        .options('/api/v1/biens')
        .set('Origin', 'http://localhost:4200')
        .set('Access-Control-Request-Method', 'GET')
        .expect(204);

      expect(response.headers['access-control-allow-origin']).toBe(
        'http://localhost:4200',
      );
      expect(response.headers['access-control-allow-credentials']).toBe('true');
    });

    it('n’autorise pas une origine inconnue', async () => {
      const response = await request(app.getHttpServer())
        .options('/api/v1/biens')
        .set('Origin', 'https://malveillant.example')
        .set('Access-Control-Request-Method', 'GET');

      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });
  });
});
