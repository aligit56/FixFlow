// ============================================
// Application Bootstrap
// ============================================
// This file starts the NestJS application.
// It sets the global /api prefix and listens
// on the configured port (default 3000).
// ============================================

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Enable CORS for local demo UI and expose custom X-Request-Id header
  app.enableCors({
    exposedHeaders: ['X-Request-Id'],
  });

  // Global API prefix: all routes start with /api
  app.setGlobalPrefix('api');

  // Read port from environment or default to 3000
  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 3000);

  await app.listen(port);
  console.log(`FixFlow API running on http://localhost:${port}/api`);
}

bootstrap();
