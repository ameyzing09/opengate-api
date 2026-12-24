import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { Role } from '../enums/role.enum.js';
import { RbacGuard, type RequestWithUser } from './rbac.guard.js';
function createContext(role?: Role): ExecutionContext {
  const request = { user: role ? { id: 'u1', role } : undefined } as RequestWithUser;
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as ExecutionContext;
}

describe('RbacGuard', () => {
  it('allows access when user has a required role', () => {
    const getAllAndOverride = vi.fn().mockReturnValue([Role.CHAIRMAN]);
    const reflector = { getAllAndOverride } as unknown as Reflector;
    const guard = new RbacGuard(reflector);
    expect(guard.canActivate(createContext(Role.CHAIRMAN))).toBe(true);
    expect(getAllAndOverride).toHaveBeenCalled();
  });

  it('blocks unauthorized roles with 403', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue([Role.CHAIRMAN]),
    } as unknown as Reflector;
    const guard = new RbacGuard(reflector);
    expect(() => guard.canActivate(createContext(Role.GUARD))).toThrow(
      ForbiddenException,
    );
  });

  it('allows access when no roles are required', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const guard = new RbacGuard(reflector);
    expect(guard.canActivate(createContext(Role.GUARD))).toBe(true);
  });
});