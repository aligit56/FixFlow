// ============================================
// FixFlow - Request Lifecycle Instrumented Controller
// ============================================
// Specifically provides the instrumented protected route
// required by Assignment Section 6 (3 marks) to demonstrate:
// 1. Success execution: Middleware -> Guard -> Pipe -> Controller -> Interceptor
// 2. Auth failure (401): Guard rejects; Pipe, Controller, Interceptor skipped
// 3. Validation failure (400): Pipe rejects; Controller, Interceptor skipped
// ============================================

import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  UseGuards,
  NotFoundException,
  Inject,
} from '@nestjs/common';
import { JwtAuthGuard, RolesGuard, Roles, CurrentUser } from '../auth';
import { UserRole } from '../shared/enums';
import { SafeUser } from '../shared/models';
import { FIXFLOW_STORE, IFixFlowStore } from '../storage';

@Controller('lifecycle')
export class LifecycleController {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore,
  ) {}

  /**
   * Instrumented protected route with full cross-cutting pipeline.
   * Uses the globally registered response interceptor with its route guards and pipe.
   */
  @Get('instrumented/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.REQUESTER, UserRole.TECHNICIAN, UserRole.DISPATCHER)
  getInstrumented(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const request = this.store.findServiceRequestById(id);
    if (!request) {
      throw new NotFoundException(`Service request with ID ${id} not found`);
    }

    return {
      message: 'Lifecycle demonstration successful',
      requestId: request.id,
      title: request.title,
      status: request.status,
      accessedBy: user.email,
    };
  }
}
