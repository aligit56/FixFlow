import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { recordLifecycleStage } from '../../shared/utils/lifecycle-trace';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(err: any, user: any, info: any, context: ExecutionContext) {
    const req = context?.switchToHttp()?.getRequest();
    if (err || !user) {
      recordLifecycleStage(req, 'auth_guard_reject');
      const message =
        info?.message === 'jwt expired'
          ? 'Token has expired'
          : info?.message === 'No auth token'
            ? 'Missing authentication token'
            : 'Invalid or missing authentication token';
      throw err || new UnauthorizedException(message);
    }
    recordLifecycleStage(req, 'auth_guard');
    return user;
  }
}
