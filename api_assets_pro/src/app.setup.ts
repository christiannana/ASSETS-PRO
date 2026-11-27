import { RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { bodyParserErrorMiddleware } from './common/errors/body-parser-error';
import { requestIdMiddleware } from './common/logger/logger.options';
import { AppConfiguration } from './config/configuration';

const JSON_BODY_LIMIT = '1mb';

/**
 * HTTP-level configuration shared by `main.ts` and the e2e tests,
 * so that tests exercise exactly the production pipeline.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<AppConfiguration, true>>(ConfigService);
  const appConfig = config.get('app', { infer: true });
  const corsConfig = config.get('cors', { infer: true });

  app.useLogger(app.get(Logger));
  app.flushLogs();

  if (appConfig.trustProxy) {
    app.set('trust proxy', 1);
  }

  app.use(requestIdMiddleware);
  app.use(helmet());
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  app.use(bodyParserErrorMiddleware);

  const allowedOrigins = new Set(corsConfig.origins);
  app.enableCors({
    origin: (origin, callback) => {
      // Requests without Origin (mobile app, server-to-server, curl) are not subject to CORS.
      callback(null, !origin || allowedOrigins.has(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: ['X-Request-Id', 'Content-Disposition'],
    maxAge: 3600,
  });

  app.setGlobalPrefix(appConfig.globalPrefix, {
    exclude: [{ path: appConfig.healthPath, method: RequestMethod.GET }],
  });
}
