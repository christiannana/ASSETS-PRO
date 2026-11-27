import {
  ClassSerializerInterceptor,
  ExecutionContext,
  Module,
  RequestMethod,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  APP_FILTER,
  APP_GUARD,
  APP_INTERCEPTOR,
  APP_PIPE,
  Reflector,
} from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoggerModule } from 'nestjs-pino';
import { RequestActorInterceptor } from './common/context/request-actor.interceptor';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { StorageModule } from './common/storage/storage.module';
import { buildLoggerOptions } from './common/logger/logger.options';
import { validationExceptionFactory } from './common/validation/validation-exception.factory';
import configuration, { AppConfiguration } from './config/configuration';
import { buildDataSourceOptions } from './database/typeorm.options';
import { AssetCategoriesModule } from './modules/asset-categories/asset-categories.module';
import { AssetFamiliesModule } from './modules/asset-families/asset-families.module';
import { AssetsModule } from './modules/assets/assets.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { STRICT_THROTTLE_KEY } from './modules/auth/decorators/auth.decorators';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from './modules/auth/guards/permissions.guard';
import { BarcodesModule } from './modules/barcodes/barcodes.module';
import { CostCentersModule } from './modules/cost-centers/cost-centers.module';
import { DepartmentsModule } from './modules/departments/departments.module';
import { DepreciationModule } from './modules/depreciation/depreciation.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { HealthModule } from './modules/health/health.module';
import { ImportExportModule } from './modules/import-export/import-export.module';
import { InventoryCampaignsModule } from './modules/inventory-campaigns/inventory-campaigns.module';
import { LocationsModule } from './modules/locations/locations.module';
import { PlacesModule } from './modules/places/places.module';
import { RolesModule } from './modules/roles/roles.module';
import { SettingsModule } from './modules/settings/settings.module';
import { SitesModule } from './modules/sites/sites.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { TransfersModule } from './modules/transfers/transfers.module';
import { UsersModule } from './modules/users/users.module';
import { ZonesModule } from './modules/zones/zones.module';

type AppConfigService = ConfigService<AppConfiguration, true>;

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: process.env.DOTENV_PATH ?? '.env',
      load: [configuration],
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfigService) => ({
        ...buildLoggerOptions(
          config.get('logger', { infer: true }),
          config.get('app.healthPath', { infer: true }),
        ),
        // Named wildcard (path-to-regexp v8). The legacy `*` becomes `/api/v1/*`
        // once the global prefix is applied and triggers LegacyRouteConverter.
        forRoutes: [{ path: '{*splat}', method: RequestMethod.ALL }],
      }),
    }),
    StorageModule,
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfigService) =>
        buildDataSourceOptions(config.get('database', { infer: true })),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService, Reflector],
      useFactory: (config: AppConfigService, reflector: Reflector) => {
        const { ttlMs, limit, authLimit } = config.get('throttle', {
          infer: true,
        });
        return {
          throttlers: [
            {
              name: 'default',
              ttl: ttlMs,
              limit: (context: ExecutionContext) =>
                reflector.getAllAndOverride<boolean>(STRICT_THROTTLE_KEY, [
                  context.getHandler(),
                  context.getClass(),
                ])
                  ? authLimit
                  : limit,
            },
          ],
        };
      },
    }),
    HealthModule,
    AuthModule,
    UsersModule,
    RolesModule,
    SitesModule,
    LocationsModule,
    ZonesModule,
    PlacesModule,
    DepartmentsModule,
    CostCentersModule,
    SuppliersModule,
    AssetFamiliesModule,
    AssetCategoriesModule,
    AssetsModule,
    BarcodesModule,
    DocumentsModule,
    TransfersModule,
    InventoryCampaignsModule,
    DepreciationModule,
    ImportExportModule,
    AuditModule,
    SettingsModule,
  ],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: validationExceptionFactory,
      }),
    },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ClassSerializerInterceptor },
    { provide: APP_INTERCEPTOR, useClass: RequestActorInterceptor },
    // Global guards run in this order: rate limit, authentication, permissions.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    { provide: APP_GUARD, useExisting: PermissionsGuard },
  ],
})
export class AppModule {}
