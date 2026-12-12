// ============================================
// FixFlow - Dashboard Controller
// ============================================
// Unified role-specific dashboard endpoint:
// GET /api/dashboard
// ============================================

import { Controller, Get, UseGuards } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { JwtAuthGuard, CurrentUser } from '../auth';
import { SafeUser } from '../shared/models';
import {
  DispatcherDashboard,
  RequesterDashboard,
  TechnicianDashboard,
} from './reports.interface';

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly reportsService: ReportsService) {}

  /**
   * Unified role-based dashboard endpoint.
   * Returns the appropriate dashboard based on the authenticated user's role.
   */
  @Get()
  getDashboard(
    @CurrentUser() user: SafeUser,
  ): Promise<RequesterDashboard | TechnicianDashboard | DispatcherDashboard> {
    return this.reportsService.getDashboard(user);
  }
}
