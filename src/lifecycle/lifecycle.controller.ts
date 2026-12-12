// ============================================
// FixFlow - Request Lifecycle Instrumented Controller
// ============================================
// Provides the instrumented protected route required by Assignment Section 6:
// 1. Success (200): Middleware -> AuthGuard -> RolesGuard -> Interceptor(entry) -> Pipe -> Controller -> Service -> Interceptor(response) -> ResponseFinishLog
// 2. Auth failure (401): Middleware -> AuthGuard(reject) -> ResponseFinishLog
// 3. Validation failure (400): Middleware -> AuthGuard -> RolesGuard -> Interceptor(entry) -> Pipe(reject) -> Interceptor(error) -> ResponseFinishLog
// ============================================

import {
  ArgumentMetadata,
  Controller,
  Get,
  Inject,
  Injectable,
  Param,
  ParseIntPipe,
  Req,
  Scope,
  UseGuards,
} from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { Request } from 'express';
import { JwtAuthGuard, RolesGuard, Roles, CurrentUser } from '../auth';
import { UserRole } from '../shared/enums';
import { SafeUser } from '../shared/models';
import { RequestsService } from '../requests/requests.service';
import { recordLifecycleStage } from '../shared/utils/lifecycle-trace';

@Injectable({ scope: Scope.REQUEST })
class InstrumentedParseIntPipe extends ParseIntPipe {
  constructor(@Inject(REQUEST) private readonly req: Request) {
    super();
  }

  async transform(value: string, metadata: ArgumentMetadata): Promise<number> {
    try {
      const parsed = await super.transform(value, metadata);
      recordLifecycleStage(this.req, 'pipe');
      return parsed;
    } catch (err) {
      recordLifecycleStage(this.req, 'pipe_reject');
      throw err;
    }
  }
}

@Controller('lifecycle')
export class LifecycleController {
  constructor(private readonly requestsService: RequestsService) {}

  /**
   * Instrumented protected route with full cross-cutting pipeline.
   * Enforces request-level authorization via RequestsService.findOne().
   */
  @Get('instrumented/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.REQUESTER, UserRole.TECHNICIAN, UserRole.DISPATCHER)
  async getInstrumented(
    @Req() req: Request,
    @CurrentUser() user: SafeUser,
    @Param('id', InstrumentedParseIntPipe) id: number,
  ) {
    recordLifecycleStage(req, 'controller');

    const request = await this.requestsService.findOne(user, id);
    recordLifecycleStage(req, 'service');

    return {
      message: 'Lifecycle demonstration successful',
      requestId: request.id,
      title: request.title,
      status: request.status,
      accessedBy: user.email,
      lifecycleStages: [...((req as any).lifecycleStages || [])],
    };
  }
}
