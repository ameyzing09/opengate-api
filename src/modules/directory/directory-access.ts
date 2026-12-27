import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';

const COMMITTEE: readonly Role[] = [Role.SECRETARY, Role.CHAIRMAN];

export function assertDirectoryRole(user: AuthenticatedUser): void {
  if (user.role === Role.GUARD || user.role === Role.TREASURER) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function assertCommittee(user: AuthenticatedUser): void {
  assertDirectoryRole(user);
  if (!COMMITTEE.includes(user.role)) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function resolveManagedFlatId(
  user: AuthenticatedUser,
  flatId: string,
): string {
  assertDirectoryRole(user);
  if (user.role === Role.RESIDENT) {
    if (!user.flatId) {
      throw new ForbiddenException('Resident has no assigned flat');
    }
    if (user.flatId !== flatId) {
      throw new NotFoundException('Flat not found');
    }
    return user.flatId;
  }
  if (!COMMITTEE.includes(user.role)) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
  return flatId;
}

export function requireResidentFlat(user: AuthenticatedUser): string {
  assertDirectoryRole(user);
  if (user.role !== Role.RESIDENT || !user.flatId) {
    throw new ForbiddenException('Resident has no assigned flat');
  }
  return user.flatId;
}
