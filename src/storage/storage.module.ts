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
import { FIXFLOW_STORE } from './store.token';
import { InMemoryStore } from './in-memory.store';

@Global() // Makes FIXFLOW_STORE available everywhere without importing StorageModule in each module
@Module({
  providers: [
    {
      provide: FIXFLOW_STORE,
      useClass: InMemoryStore,
    },
  ],
  exports: [FIXFLOW_STORE],
})
export class StorageModule {}
