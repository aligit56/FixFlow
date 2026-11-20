import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../../shared/enums';

export const ROLES_KEY = 'roles';

/**
 * Decorator to attach required UserRoles to route handlers or controllers.
 * Example: @Roles(UserRole.DISPATCHER)
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
