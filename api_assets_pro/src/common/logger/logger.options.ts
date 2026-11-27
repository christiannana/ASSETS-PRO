import type { IncomingMessage, ServerResponse } from 'node:http';
import { uuidV7 } from '../ids/uuid-v7';
import type { Params } from 'nestjs-pino';
import { AppConfiguration } from '../../config/configuration';

export const REQUEST_ID_HEADER = 'x-request-id';

/** Accept a client-provided request id only if it is short and harmless. */
const ACCEPTED_REQUEST_ID = /^[A-Za-z0-9._-]{8,100}$/;

const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.motDePasse',
  '*.nouveauMotDePasse',
  '*.ancienMotDePasse',
  '*.motDePasseHash',
  '*.refreshToken',
  '*.accessToken',
  '*.token',
];

type RequestWithId = IncomingMessage & { id?: string | number };

export function resolveRequestId(
  req: IncomingMessage,
  res: ServerResponse,
): string {
  const header = req.headers[REQUEST_ID_HEADER];
  const candidate = Array.isArray(header) ? header[0] : header;
  const requestId =
    candidate && ACCEPTED_REQUEST_ID.test(candidate) ? candidate : uuidV7();
  res.setHeader('X-Request-Id', requestId);
  return requestId;
}

/**
 * Registered before the body parsers so that errors raised while parsing the body
 * (malformed JSON, payload too large) still carry a request id.
 */
export function requestIdMiddleware(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  (req as RequestWithId).id = resolveRequestId(req, res);
  next();
}

function reuseOrResolveRequestId(
  req: IncomingMessage,
  res: ServerResponse,
): string | number {
  return (req as RequestWithId).id ?? resolveRequestId(req, res);
}

export function buildLoggerOptions(
  logger: AppConfiguration['logger'],
  healthPath: string,
): Params {
  return {
    pinoHttp: {
      level: logger.level,
      genReqId: reuseOrResolveRequestId,
      redact: { paths: REDACTED_PATHS, censor: '[MASQUÉ]' },
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      autoLogging: {
        ignore: (req) => req.url === `/${healthPath}`,
      },
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
      },
      transport: logger.pretty
        ? {
            target: 'pino-pretty',
            options: {
              singleLine: true,
              translateTime: 'SYS:standard',
              ignore: 'pid,hostname',
            },
          }
        : undefined,
    },
  };
}
