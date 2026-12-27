import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';

const TRANSPARENT: readonly Role[] = [
  Role.RESIDENT,
  Role.TREASURER,
  Role.CHAIRMAN,
  Role.SECRETARY,
];

export function assertNotGuard(user: AuthenticatedUser): void {
  if (user.role === Role.GUARD) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function assertTreasurer(user: AuthenticatedUser): void {
  if (user.role !== Role.TREASURER) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function assertBillReaders(user: AuthenticatedUser): void {
  if (user.role !== Role.TREASURER && user.role !== Role.CHAIRMAN) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function assertNocReaders(user: AuthenticatedUser): void {
  if (
    user.role !== Role.TREASURER &&
    user.role !== Role.CHAIRMAN &&
    user.role !== Role.SECRETARY
  ) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function assertTransparentReader(user: AuthenticatedUser): void {
  if (!TRANSPARENT.includes(user.role)) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function requireResidentFlat(user: AuthenticatedUser): string {
  if (user.role !== Role.RESIDENT) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
  if (!user.flatId) {
    throw new ForbiddenException('Resident has no assigned flat');
  }
  return user.flatId;
}
