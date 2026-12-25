import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import {
  type AuthenticatedUser,
  type RequestWithUser,
} from './rbac.guard.js';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    if (!user) {
      throw new Error('CurrentUser used without JwtAuthGuard');
    }
    return user;
  },
);