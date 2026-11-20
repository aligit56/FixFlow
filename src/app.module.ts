// ============================================
// Root Application Module
// ============================================
// This is the entry point module that ties
// everything together. NestJS starts here and
// discovers all imported modules.
// ============================================

import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';

// Feature modules
import { HealthModule } from './health';
import { StorageModule } from './storage';
import { AuthModule } from './auth';
import { UsersModule } from './users';
import { CategoriesModule } from './categories';
import { RequestsModule } from './requests';
import { ReportsModule } from './reports';

@Module({
  imports: [
    // Load .env file and make it available via ConfigService
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Core infrastructure
    StorageModule,
    HealthModule,

    // Feature modules (stubs in Phase 1)
    AuthModule,
    UsersModule,
    CategoriesModule,
    RequestsModule,
    ReportsModule,
  ],
  providers: [
    // Global validation pipe — validates all incoming DTOs
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        transform: true,           // Auto-transform payloads to DTO instances
        whitelist: true,           // Strip properties not in the DTO
        forbidNonWhitelisted: true, // Throw 400 if unknown properties sent
      }),
    },
  ],
})
export class AppModule {}
