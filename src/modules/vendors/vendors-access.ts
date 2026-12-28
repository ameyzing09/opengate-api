import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';

const MC: readonly Role[] = [Role.CHAIRMAN, Role.SECRETARY, Role.TREASURER];

export function assertVendorMc(user: AuthenticatedUser): void {
  if (!MC.includes(user.role)) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function assertVendorWriter(user: AuthenticatedUser): void {
  if (user.role !== Role.CHAIRMAN && user.role !== Role.SECRETARY) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}
