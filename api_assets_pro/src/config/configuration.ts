import { parseDurationToSeconds } from '../common/utils/duration.util';
import { validateEnv } from './env.validation';

export type NodeEnv = 'development' | 'production' | 'test';

export interface DatabaseConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  name: string;
  ssl: boolean;
  logging: boolean;
  poolMax: number;
  migrationsRun: boolean;
}

export interface AppConfiguration {
  app: {
    nodeEnv: NodeEnv;
    port: number;
    trustProxy: boolean;
    globalPrefix: string;
    healthPath: string;
  };
  logger: {
    level: string;
    pretty: boolean;
  };
  database: DatabaseConfig;
  cors: {
    origins: string[];
  };
  throttle: {
    ttlMs: number;
    limit: number;
    authLimit: number;
  };
  jwt: {
    accessSecret: string;
    accessTtlSeconds: number;
    refreshSecret: string;
    refreshTtlSeconds: number;
    passwordResetTtlMinutes: number;
  };
  storage: {
    driver: 'local';
    localPath: string;
  };
  firebase: {
    bucket: string;
    serviceAccountPath: string;
  };
  mail: {
    driver: 'smtp' | 'log';
    host?: string;
    port: number;
    secure: boolean;
    user?: string;
    password?: string;
    from: string;
    resetPasswordUrl?: string;
  };
  bootstrapAdmin: {
    email?: string;
    password?: string;
  };
}

export const GLOBAL_PREFIX = 'api/v1';
export const HEALTH_PATH = 'api/health';

export function buildDatabaseConfig(
  env: Record<string, unknown>,
): DatabaseConfig {
  return {
    host: env.DB_HOST as string,
    port: env.DB_PORT as number,
    username: env.DB_USERNAME as string,
    password: env.DB_PASSWORD as string,
    name: env.DB_NAME as string,
    ssl: env.DB_SSL as boolean,
    logging: env.DB_LOGGING as boolean,
    poolMax: env.DB_POOL_MAX as number,
    migrationsRun: env.DB_MIGRATIONS_RUN as boolean,
  };
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function buildConfiguration(
  env: Record<string, unknown>,
): AppConfiguration {
  return {
    app: {
      nodeEnv: env.NODE_ENV as NodeEnv,
      port: env.PORT as number,
      trustProxy: env.TRUST_PROXY as boolean,
      globalPrefix: GLOBAL_PREFIX,
      healthPath: HEALTH_PATH,
    },
    logger: {
      level: env.LOG_LEVEL as string,
      pretty: env.LOG_PRETTY as boolean,
    },
    database: buildDatabaseConfig(env),
    cors: {
      origins: (env.CORS_ORIGINS as string)
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    },
    throttle: {
      ttlMs: (env.THROTTLE_TTL_SECONDS as number) * 1000,
      limit: env.THROTTLE_LIMIT as number,
      authLimit: env.THROTTLE_AUTH_LIMIT as number,
    },
    jwt: {
      accessSecret: env.JWT_ACCESS_SECRET as string,
      accessTtlSeconds: parseDurationToSeconds(
        env.JWT_ACCESS_EXPIRES_IN as string,
      ),
      refreshSecret: env.JWT_REFRESH_SECRET as string,
      refreshTtlSeconds: parseDurationToSeconds(
        env.JWT_REFRESH_EXPIRES_IN as string,
      ),
      passwordResetTtlMinutes: env.PASSWORD_RESET_TOKEN_TTL_MINUTES as number,
    },
    storage: {
      driver: env.STORAGE_DRIVER as 'local',
      localPath: (typeof env.STORAGE_DIR === 'string' &&
      env.STORAGE_DIR.length > 0
        ? env.STORAGE_DIR
        : env.STORAGE_LOCAL_PATH) as string,
    },
    firebase: {
      bucket: (env.FIREBASE_STORAGE_BUCKET as string) ?? '',
      serviceAccountPath: (env.FIREBASE_SERVICE_ACCOUNT_PATH as string) ?? '',
    },
    mail: {
      driver: env.MAIL_DRIVER as 'smtp' | 'log',
      host: optionalString(env.SMTP_HOST),
      port: env.SMTP_PORT as number,
      secure: env.SMTP_SECURE as boolean,
      user: optionalString(env.SMTP_USER),
      password: optionalString(env.SMTP_PASSWORD),
      from: env.MAIL_FROM as string,
      resetPasswordUrl: optionalString(env.FRONTEND_RESET_PASSWORD_URL),
    },
    bootstrapAdmin: {
      email: optionalString(env.ADMIN_EMAIL),
      password: optionalString(env.ADMIN_INITIAL_PASSWORD),
    },
  };
}

export default (): AppConfiguration =>
  buildConfiguration(validateEnv(process.env));
