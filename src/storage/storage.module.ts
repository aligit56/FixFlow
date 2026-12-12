// ============================================
// Storage Module
// ============================================
// Registers the FIXFLOW_STORE token with the
// InMemoryStore implementation and exports it
// so other modules can inject it.
//
// To swap storage: change the useClass here.
// No business-service code needs to change.
// ============================================

import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FIXFLOW_STORE } from './store.token';
import { InMemoryStore } from './in-memory.store';
import { PostgresStore } from './postgres.store';

@Global() // Makes FIXFLOW_STORE available everywhere without importing StorageModule in each module
@Module({
  providers: [
    {
      provide: FIXFLOW_STORE,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const driver =
          process.env.NODE_ENV === 'test'
            ? 'memory'
            : configService.get<string>('STORAGE_DRIVER', 'postgres').toLowerCase();

        if (driver === 'memory') return new InMemoryStore();
        if (driver === 'postgres') return new PostgresStore(configService);
        throw new Error(
          `Unsupported STORAGE_DRIVER "${driver}". Use "postgres" or "memory".`,
        );
      },
    },
  ],
  exports: [FIXFLOW_STORE],
})
export class StorageModule {}
