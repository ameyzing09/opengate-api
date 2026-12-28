import { ForbiddenException } from '@nestjs/common';
import {
  GovernanceDocCategory,
  GovernanceDocVisibility,
} from '../../common/enums/governance.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';

const MC: readonly Role[] = [Role.CHAIRMAN, Role.SECRETARY, Role.TREASURER];
const TREASURER_CATEGORIES: readonly GovernanceDocCategory[] = [
  GovernanceDocCategory.BANK_STATEMENT,
  GovernanceDocCategory.OTHER,
];

export function isMcRole(role: Role): boolean {
  return MC.includes(role);
}

export function assertHandoverReader(user: AuthenticatedUser): void {
  if (user.role === Role.GUARD) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
  if (user.role !== Role.RESIDENT && !isMcRole(user.role)) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function assertMcRole(user: AuthenticatedUser): void {
  if (!isMcRole(user.role)) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function assertChairman(user: AuthenticatedUser): void {
  if (user.role !== Role.CHAIRMAN) {
    throw new ForbiddenException('Insufficient role for this resource');
  }
}

export function assertUploadCategory(
  user: AuthenticatedUser,
  category: GovernanceDocCategory,
): void {
  if (
    user.role === Role.TREASURER &&
    !TREASURER_CATEGORIES.includes(category)
  ) {
    throw new ForbiddenException(
      'Treasurer may upload BANK_STATEMENT or OTHER only',
    );
  }
}

export function residentMayRead(doc: {
  visibility: GovernanceDocVisibility;
  isArchived: boolean;
}): boolean {
  return (
    doc.visibility === GovernanceDocVisibility.PUBLIC && !doc.isArchived
  );
}
