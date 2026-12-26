import { CanActivate, ExecutionContext } from '@nestjs/common';
import type {
  AuthenticatedUser,
  RequestWithUser,
} from '../common/security/rbac.guard.js';

export const TEST_USER_HEADER = 'x-test-user';

export function testUserHeader(key: string): Record<string, string> {
  return { [TEST_USER_HEADER]: key };
}

/** Maps `x-test-user` to a fixed persona for deterministic Supertest runs. */
export function createStubJwtGuard(
  users: Record<string, AuthenticatedUser>,
): new () => CanActivate {
  return class StubJwtGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
      const req = context.switchToHttp().getRequest<RequestWithUser>();
      const key = String(req.headers[TEST_USER_HEADER] ?? '');
      const user = users[key];
      if (!user) {
        throw new Error(`Unknown ${TEST_USER_HEADER}: ${key}`);
      }
      req.user = user;
      return true;
    }
  };
}