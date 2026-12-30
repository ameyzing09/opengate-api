import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import type { GateEntryDomain, GateEntryDto } from './gate.types.js';
import { GateEntryRoleMapper } from './mappers/gate-entry-role.mapper.js';

export class GateStreamProjector {
  private readonly mapper = new GateEntryRoleMapper();

  project(
    user: AuthenticatedUser,
    entry: GateEntryDomain,
  ): GateEntryDto | null {
    if (user.role === Role.RESIDENT) {
      if (!user.flatId || entry.flatId !== user.flatId) {
        return null;
      }
      return this.mapper.mapForRole(Role.RESIDENT, entry);
    }
    if (user.role === Role.GUARD) {
      return this.mapper.mapForRole(Role.GUARD, entry);
    }
    return null;
  }
}
