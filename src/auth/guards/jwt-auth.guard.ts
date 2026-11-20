import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(err: any, user: any, info: any) {
    if (err || !user) {
      const message =
        info?.message === 'jwt expired'
          ? 'Token has expired'
          : info?.message === 'No auth token'
            ? 'Missing authentication token'
            : 'Invalid or missing authentication token';
      throw err || new UnauthorizedException(message);
    }
    return user;
  }
}
