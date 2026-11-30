// ============================================
// FixFlow - Request Logging & Request ID Middleware
// ============================================
// Generates a fresh X-Request-Id header for every incoming request.
// Logs method, sanitized path, final HTTP status code, and duration upon finish.
// Sanitizes output: never logs passwords, tokens, query secrets, or authorization headers.
// ============================================

import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { recordLifecycleStage } from '../utils/lifecycle-trace';

@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const startTime = Date.now();

    // 1. Always generate a fresh request ID for every incoming request
    const requestId = randomUUID();

    // Attach to request object and response header
    (req as any).id = requestId;
    req.headers['x-request-id'] = requestId;
    res.setHeader('X-Request-Id', requestId);

    recordLifecycleStage(req, 'middleware');

    // 2. Log upon response completion (captures both successes and rejections)
    res.on('finish', () => {
      recordLifecycleStage(req, 'response_finish');
      const duration = Date.now() - startTime;
      const { method, originalUrl, url } = req;
      const statusCode = res.statusCode;
      // Strip query string so sensitive query parameters are never logged
      const rawUrl = originalUrl || url || '/';
      const sanitizedPath = rawUrl.split('?')[0];

      // Sanitized log format: never prints body, query params, passwords, or tokens
      this.logger.log(
        `[${method}] ${sanitizedPath} ${statusCode} - ${duration}ms [Request-ID: ${requestId}]`,
      );
    });

    next();
  }
}
