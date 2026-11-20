// ============================================
// Health Controller
// ============================================
// A simple endpoint to verify the API is running.
// GET /api/health -> { status: "ok" }
// ============================================

import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return { status: 'ok' };
  }
}
