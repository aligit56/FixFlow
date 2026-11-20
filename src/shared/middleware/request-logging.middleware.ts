// ============================================
// FixFlow - Request Logging & Request ID Middleware
// ============================================
// Generates or propagates X-Request-Id header for every request.
// Logs method, path, final HTTP status code, and duration upon finish.
// Sanitizes output: never logs passwords, tokens, or authorization values.
// ============================================

import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';

@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const startTime = Date.now();

    // 1. Generate or adopt incoming X-Request-Id
    const existingId = req.headers['x-request-id'] as string;
    const requestId = existingId && existingId.trim() !== '' ? existingId : randomUUID();

    // Attach to request object and response header
    (req as any).id = requestId;
    req.headers['x-request-id'] = requestId;
    res.setHeader('X-Request-Id', requestId);

    // 2. Log upon response completion (captures both successes and rejections)
    res.on('finish', () => {
      const duration = Date.now() - startTime;
      const { method, originalUrl, url } = req;
      const statusCode = res.statusCode;
      const targetUrl = originalUrl || url;

      // Sanitized log format: never prints body, passwords, or tokens
      this.logger.log(
        `[${method}] ${targetUrl} ${statusCode} - ${duration}ms [Request-ID: ${requestId}]`,
      );
    });

    next();
  }
}
