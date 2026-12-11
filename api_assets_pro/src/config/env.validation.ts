import * as Joi from 'joi';
import { DURATION_PATTERN } from '../common/utils/duration.util';

export const databaseEnvSchema = Joi.object({
  DB_HOST: Joi.string().hostname().required(),
  DB_PORT: Joi.number().port().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().allow('').required(),
  DB_NAME: Joi.string().required(),
  DB_SSL: Joi.boolean().default(false),
  DB_LOGGING: Joi.boolean().default(false),
  DB_POOL_MAX: Joi.number().integer().min(1).max(200).default(10),
  DB_MIGRATIONS_RUN: Joi.boolean().default(false),
});

/** Initial administrator, used by `npm run seed` only. */
export const adminEnvSchema = Joi.object({
  ADMIN_EMAIL: Joi.string()
    .email({ tlds: { allow: false } })
    .optional()
    .allow(''),
  ADMIN_INITIAL_PASSWORD: Joi.string().max(128).optional().allow(''),
});

export const envSchema = databaseEnvSchema
  .keys({
    NODE_ENV: Joi.string()
      .valid('development', 'production', 'test')
      .default('development'),
    PORT: Joi.number().port().default(3000),
    TRUST_PROXY: Joi.boolean().default(false),

    LOG_LEVEL: Joi.string()
      .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
      .default('info'),
    LOG_PRETTY: Joi.boolean().default(false),

    CORS_ORIGINS: Joi.string().allow('').default(''),

    THROTTLE_TTL_SECONDS: Joi.number().integer().min(1).default(60),
    THROTTLE_LIMIT: Joi.number().integer().min(1).default(120),
    THROTTLE_AUTH_LIMIT: Joi.number().integer().min(1).default(10),

    JWT_ACCESS_SECRET: Joi.string().min(32).required(),
    JWT_ACCESS_EXPIRES_IN: Joi.string()
      .pattern(DURATION_PATTERN, 'durée (ex. 15m)')
      .default('15m'),
    JWT_REFRESH_SECRET: Joi.string()
      .min(32)
      .required()
      .invalid(Joi.ref('JWT_ACCESS_SECRET')),
    JWT_REFRESH_EXPIRES_IN: Joi.string()
      .pattern(DURATION_PATTERN, 'durée (ex. 7d)')
      .default('7d'),
    PASSWORD_RESET_TOKEN_TTL_MINUTES: Joi.number().integer().min(5).default(60),

    STORAGE_DRIVER: Joi.string().valid('local').default('local'),
    STORAGE_LOCAL_PATH: Joi.string().default('./storage'),
    STORAGE_DIR: Joi.string().optional().allow(''),
    FIREBASE_STORAGE_BUCKET: Joi.string().allow('').default(''),
    FIREBASE_SERVICE_ACCOUNT_PATH: Joi.string().allow('').default(''),

    MAIL_DRIVER: Joi.string().valid('smtp', 'log').default('log'),
    SMTP_HOST: Joi.string().when('MAIL_DRIVER', {
      is: 'smtp',
      then: Joi.required(),
      otherwise: Joi.optional().allow(''),
    }),
    SMTP_PORT: Joi.number().port().default(587),
    SMTP_SECURE: Joi.boolean().default(false),
    SMTP_USER: Joi.string().allow('').optional(),
    SMTP_PASSWORD: Joi.string().allow('').optional(),
    MAIL_FROM: Joi.string().default('ASSET PRO <no-reply@asset-pro.local>'),
    FRONTEND_RESET_PASSWORD_URL: Joi.string().uri().optional().allow(''),
  })
  .concat(adminEnvSchema);

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const { error, value } = envSchema.validate(config, {
    allowUnknown: true,
    abortEarly: false,
  }) as { error?: Joi.ValidationError; value: Record<string, unknown> };
  if (error) {
    const details = error.details
      .map((detail) => `- ${detail.message}`)
      .join('\n');
    throw new Error(`Configuration d'environnement invalide :\n${details}`);
  }
  return value;
}
