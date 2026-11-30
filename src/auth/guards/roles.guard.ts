import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { UserRole } from '../../shared/enums';
import { recordLifecycleStage } from '../../shared/utils/lifecycle-trace';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // If no roles are specified, access is allowed
    if (!requiredRoles || requiredRoles.length === 0) {
      recordLifecycleStage(req, 'roles_guard');
      return true;
    }

    const { user } = req;

    if (!user || !user.role) {
      recordLifecycleStage(req, 'roles_guard_reject');
      throw new ForbiddenException('Access denied: insufficient permissions');
    }

    const hasRole = requiredRoles.includes(user.role);
    if (!hasRole) {
      recordLifecycleStage(req, 'roles_guard_reject');
      throw new ForbiddenException(
        `Access denied: requires role ${requiredRoles.join(' or ')}`,
      );
    }

    recordLifecycleStage(req, 'roles_guard');
    return true;
  }
}
