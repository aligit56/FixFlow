// ============================================
// FixFlow - Response Transform Interceptor
// ============================================
// Wraps successful JSON responses as:
// { success: true, data: ..., requestId: ... }
// Preserves HTTP status codes.
// Does NOT convert exceptions or wrap twice.
// ============================================

import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Request } from 'express';

export interface EnvelopedResponse<T> {
  success: true;
  data: T;
  requestId: string;
}

@Injectable()
export class TransformInterceptor<T>
  implements NestInterceptor<T, EnvelopedResponse<T> | T>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<EnvelopedResponse<T> | T> {
    const request = context.switchToHttp().getRequest<Request>();
    const requestId =
      (request as any).id ||
      (request.headers['x-request-id'] as string) ||
      'unknown-req-id';

    return next.handle().pipe(
      map((data) => {
        // Guard: Prevent double-wrapping if already enveloped
        if (
          data &&
          typeof data === 'object' &&
          'success' in data &&
          'requestId' in data &&
          'data' in data
        ) {
          return data;
        }

        return {
          success: true,
          data: data !== undefined ? data : null,
          requestId,
        };
      }),
    );
  }
}
