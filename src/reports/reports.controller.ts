// ============================================
// FixFlow - Reports Controller
// ============================================
// Endpoints for explicit role-scoped reports:
// - GET /api/reports/requester
// - GET /api/reports/technician
// - GET /api/reports/dispatcher
// ============================================

import { Controller, Get, UseGuards } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { JwtAuthGuard, RolesGuard, Roles, CurrentUser } from '../auth';
import { UserRole } from '../shared/enums';
import { SafeUser } from '../shared/models';
import {
  DispatcherDashboard,
  RequesterDashboard,
  TechnicianDashboard,
} from './reports.interface';

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  /**
   * Requester dashboard. Scoped strictly to the authenticated requester.
   */
  @Get('requester')
  @UseGuards(RolesGuard)
  @Roles(UserRole.REQUESTER)
  getRequesterDashboard(
    @CurrentUser() user: SafeUser,
  ): Promise<RequesterDashboard> {
    return this.reportsService.getRequesterDashboard(user);
  }

  /**
   * Technician dashboard. Scoped strictly to the authenticated technician.
   */
  @Get('technician')
  @UseGuards(RolesGuard)
  @Roles(UserRole.TECHNICIAN)
  getTechnicianDashboard(
    @CurrentUser() user: SafeUser,
  ): Promise<TechnicianDashboard> {
    return this.reportsService.getTechnicianDashboard(user);
  }

  /**
   * Dispatcher operational dashboard with system-wide analytics.
   */
  @Get('dispatcher')
  @UseGuards(RolesGuard)
  @Roles(UserRole.DISPATCHER)
  getDispatcherDashboard(): Promise<DispatcherDashboard> {
    return this.reportsService.getDispatcherDashboard();
  }
}
