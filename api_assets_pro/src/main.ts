import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { AppConfiguration } from './config/configuration';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  configureApp(app);
  app.enableShutdownHooks();

  const config = app.get<ConfigService<AppConfiguration, true>>(ConfigService);
  await app.listen(config.get('app.port', { infer: true }));
}


void bootstrap();
