import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpStatus,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import {
  EntityNotFoundError,
  OptimisticLockVersionMismatchError,
  QueryFailedError,
} from 'typeorm';
import {
  AllExceptionsFilter,
  ErrorResponseBody,
} from './all-exceptions.filter';

interface MockResponse {
  headersSent: boolean;
  status: jest.Mock;
  json: jest.Mock;
}

function createHost(
  options: { requestId?: string; url?: string; headersSent?: boolean } = {},
): { host: ArgumentsHost; response: MockResponse } {
  const response: MockResponse = {
    headersSent: options.headersSent ?? false,
    status: jest.fn(),
    json: jest.fn(),
  };
  response.status.mockReturnValue(response);
  const request = {
    id: options.requestId,
    originalUrl: options.url ?? '/api/v1/biens?page=1',
    url: options.url ?? '/api/v1/biens?page=1',
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, response };
}

function queryFailed(driverError: Record<string, unknown>): QueryFailedError {
  return new QueryFailedError(
    'INSERT INTO ...',
    [],
    Object.assign(new Error('db error'), driverError),
  );
}

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;

  beforeEach(() => {
    filter = new AllExceptionsFilter();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  function respond(
    exception: unknown,
    options?: Parameters<typeof createHost>[0],
  ): {
    status: number;
    body: ErrorResponseBody;
    response: MockResponse;
  } {
    const { host, response } = createHost(options);
    filter.catch(exception, host);
    const status = response.status.mock.calls[0]?.[0] as number;
    const body = response.json.mock.calls[0]?.[0] as ErrorResponseBody;
    return { status, body, response };
  }

  describe('format de réponse (section 8)', () => {
    it('renvoie le format uniforme avec requestId, path et timestamp', () => {
      const { status, body } = respond(
        new NotFoundException('Bien introuvable.'),
        { requestId: 'req-12345678' },
      );

      expect(status).toBe(404);
      expect(body).toEqual({
        statusCode: 404,
        error: 'Ressource introuvable',
        message: 'Bien introuvable.',
        path: '/api/v1/biens?page=1',
        timestamp: expect.any(String),
        requestId: 'req-12345678',
      });
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    });

    it("renvoie requestId à null lorsque la requête n'a pas d'identifiant", () => {
      const { body } = respond(new ForbiddenException());
      expect(body.requestId).toBeNull();
    });

    it('omet details lorsque rien n’est à détailler', () => {
      const { body } = respond(new ConflictException('Déjà existant.'));
      expect(body).not.toHaveProperty('details');
    });

    it('ne réécrit pas une réponse déjà envoyée', () => {
      const { response } = respond(new BadRequestException(), {
        headersSent: true,
      });
      expect(response.status).not.toHaveBeenCalled();
      expect(response.json).not.toHaveBeenCalled();
    });
  });

  describe('HttpException', () => {
    it('remplace les messages anglais par défaut par un message français', () => {
      const { body } = respond(new ForbiddenException());
      expect(body.statusCode).toBe(403);
      expect(body.error).toBe('Accès refusé');
      expect(body.message).toBe(
        "Vous n'avez pas les droits nécessaires pour effectuer cette action.",
      );
    });

    it('traduit le message de route inconnue de NestJS', () => {
      const { body } = respond(
        new NotFoundException('Cannot GET /api/v1/inconnu'),
      );
      expect(body.message).toBe('Route introuvable : GET /api/v1/inconnu');
    });

    it('conserve message et details fournis sous forme d’objet', () => {
      const { body } = respond(
        new BadRequestException({
          message: 'Les données envoyées sont invalides.',
          details: [
            { champ: 'nom', messages: ['Le champ « nom » est obligatoire.'] },
          ],
        }),
      );
      expect(body.statusCode).toBe(400);
      expect(body.message).toBe('Les données envoyées sont invalides.');
      expect(body.details).toEqual([
        { champ: 'nom', messages: ['Le champ « nom » est obligatoire.'] },
      ]);
    });

    it('transforme un tableau de messages en erreur de validation', () => {
      const { body } = respond(
        new BadRequestException(['nom should not be empty']),
      );
      expect(body.message).toBe('Les données envoyées sont invalides.');
      expect(body.details).toEqual(['nom should not be empty']);
    });

    it('traduit l’erreur du limiteur de débit', () => {
      const { status, body } = respond(new ThrottlerException());
      expect(status).toBe(429);
      expect(body.error).toBe('Trop de requêtes');
      expect(body.message).toBe(
        'Trop de requêtes : veuillez réessayer plus tard.',
      );
    });

    it('réduit la réponse de @nestjs/terminus à l’état de chaque dépendance', () => {
      const { status, body } = respond(
        new ServiceUnavailableException({
          status: 'error',
          info: {},
          error: {
            database: {
              status: 'down',
              message: 'connect ECONNREFUSED 10.0.0.1:5432',
            },
          },
          details: {
            database: {
              status: 'down',
              message: 'connect ECONNREFUSED 10.0.0.1:5432',
            },
          },
        }),
      );
      expect(status).toBe(503);
      expect(body.message).toBe(
        'Le service est indisponible : une dépendance ne répond pas.',
      );
      expect(body.details).toEqual({ database: 'down' });
      expect(JSON.stringify(body)).not.toContain('ECONNREFUSED');
    });
  });

  describe('erreurs TypeORM / PostgreSQL', () => {
    it('traduit une violation d’unicité en 409', () => {
      const { status, body } = respond(
        queryFailed({
          code: '23505',
          constraint: 'uq_sites_code',
          detail: 'Key (lower(code::text))=(abj) already exists.',
        }),
      );
      expect(status).toBe(409);
      expect(body.error).toBe('Conflit');
      expect(body.message).toBe(
        'Une ressource existe déjà avec la même valeur pour « code ».',
      );
      expect(body.details).toEqual({
        champs: ['code'],
        contrainte: 'uq_sites_code',
      });
      expect(JSON.stringify(body)).not.toContain('abj');
    });

    it('traduit une ressource encore référencée en 409', () => {
      const { status, body } = respond(
        queryFailed({
          code: '23503',
          constraint: 'fk_localisations_site_id',
          detail:
            'Key (id)=(6f1c...) is still referenced from table "localisations".',
        }),
      );
      expect(status).toBe(409);
      expect(body.details).toEqual({
        tableLiee: 'localisations',
        contrainte: 'fk_localisations_site_id',
      });
    });

    it('traduit une référence inexistante en 422', () => {
      const { status, body } = respond(
        queryFailed({
          code: '23503',
          constraint: 'fk_zones_localisation_id',
          detail:
            'Key (localisation_id)=(6f1c...) is not present in table "localisations".',
        }),
      );
      expect(status).toBe(422);
      expect(body.message).toBe(
        "La référence fournie pour « localisationId » n'existe pas.",
      );
    });

    it('traduit une violation de CHECK en 422', () => {
      const { status, body } = respond(
        queryFailed({
          code: '23514',
          constraint: 'chk_biens_immos_valeur_acquisition',
        }),
      );
      expect(status).toBe(422);
      expect(body.details).toEqual({
        contrainte: 'chk_biens_immos_valeur_acquisition',
      });
    });

    it('renvoie une 500 générique sans fuite pour une erreur SQL inconnue', () => {
      const { status, body } = respond(
        queryFailed({
          code: '42P01',
          message: 'relation "secrets" does not exist',
        }),
      );
      expect(status).toBe(500);
      expect(body.message).toBe(
        'Une erreur interne est survenue. Veuillez réessayer plus tard.',
      );
      expect(JSON.stringify(body)).not.toContain('secrets');
    });

    it('traduit EntityNotFoundError en 404', () => {
      const { status } = respond(new EntityNotFoundError('Asset', { id: 'x' }));
      expect(status).toBe(404);
    });

    it('traduit un conflit de version optimiste en 409', () => {
      const { status, body } = respond(
        new OptimisticLockVersionMismatchError('Asset', 2, 3),
      );
      expect(status).toBe(409);
      expect(body.message).toContain('modifiée entre-temps');
    });
  });

  describe('autres erreurs', () => {
    it('traduit un JSON mal formé du body-parser en 400', () => {
      const { status, body } = respond(
        Object.assign(new SyntaxError('Unexpected token'), {
          type: 'entity.parse.failed',
          status: 400,
        }),
      );
      expect(status).toBe(400);
      expect(body.message).toBe(
        "Le corps de la requête n'est pas un JSON valide.",
      );
    });

    it('traduit un corps trop volumineux en 413', () => {
      const { status } = respond(
        Object.assign(new Error('request entity too large'), {
          type: 'entity.too.large',
          status: 413,
        }),
      );
      expect(status).toBe(413);
    });

    it('traduit un fichier Multer trop volumineux en 413', () => {
      const error = new Error('File too large');
      error.name = 'MulterError';
      const { status, body } = respond(
        Object.assign(error, { code: 'LIMIT_FILE_SIZE' }),
      );
      expect(status).toBe(413);
      expect(body.message).toContain('100 Mo');
    });

    it('masque une erreur inattendue derrière une 500 et la journalise', () => {
      const { status, body } = respond(new Error('mot de passe en clair'), {
        requestId: 'req-abcdefgh',
      });
      expect(status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(body.error).toBe('Erreur interne du serveur');
      expect(JSON.stringify(body)).not.toContain('mot de passe');
      expect(Logger.prototype.error).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: 'req-abcdefgh' }),
      );
    });

    it('ne journalise pas les erreurs client en niveau error', () => {
      respond(new BadRequestException());
      expect(Logger.prototype.error).not.toHaveBeenCalled();
    });
  });
});
