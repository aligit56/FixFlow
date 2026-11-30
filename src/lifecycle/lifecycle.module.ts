// ============================================
// FixFlow - Lifecycle Module
// ============================================

import { Module } from '@nestjs/common';
import { LifecycleController } from './lifecycle.controller';
import { RequestsModule } from '../requests';

@Module({
  imports: [RequestsModule],
  controllers: [LifecycleController],
})
export class LifecycleModule {}
