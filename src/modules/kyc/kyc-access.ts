import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';

const COMMITTEE: readonly Role[] = [Role.SECRETARY, Role.CHAIRMAN];

export function assertKycRole(user: AuthenticatedUser): void {
  if (user.role === Role.GUARD || user.role === Role.TREASURER) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
  if (
    user.role !== Role.RESIDENT &&
    !COMMITTEE.includes(user.role)
  ) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function assertKycCommittee(user: AuthenticatedUser): void {
  assertKycRole(user);
  if (!COMMITTEE.includes(user.role)) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function resolveKycFlatId(
  user: AuthenticatedUser,
  requestedFlatId: string | undefined,
): string {
  assertKycRole(user);
  if (user.role === Role.RESIDENT) {
    if (!user.flatId) {
      throw new ForbiddenException('Resident has no assigned flat');
    }
    if (requestedFlatId && requestedFlatId !== user.flatId) {
      throw new NotFoundException('Flat not found');
    }
    return user.flatId;
  }
  if (!requestedFlatId) {
    throw new ForbiddenException('flatId is required');
  }
  return requestedFlatId;
}

export function scopedListFlatId(
  user: AuthenticatedUser,
  queryFlatId: string | undefined,
): string | undefined {
  assertKycRole(user);
  if (user.role === Role.RESIDENT) {
    if (!user.flatId) {
      throw new ForbiddenException('Resident has no assigned flat');
    }
    if (queryFlatId && queryFlatId !== user.flatId) {
      throw new NotFoundException('Flat not found');
    }
    return user.flatId;
  }
  return queryFlatId;
}

export function assertOwnsFlat(
  user: AuthenticatedUser,
  flatId: string,
): void {
  if (user.role !== Role.RESIDENT) {
    return;
  }
  if (!user.flatId || user.flatId !== flatId) {
    throw new NotFoundException('KYC document not found');
  }
}
