import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { SafeUser } from '../../shared/models';

/**
 * Parameter decorator to extract the authenticated SafeUser from the request object.
 * Example:
 *   @Get('profile')
 *   getProfile(@CurrentUser() user: SafeUser)
 *   or: @CurrentUser('id') userId: number
 */
export const CurrentUser = createParamDecorator(
  (data: keyof SafeUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);
