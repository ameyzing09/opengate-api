import { Inject, Injectable } from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { assertChairman } from './handover-access.js';
import { HandoverEligibleUsersRepository } from './handover-eligible-users.repository.js';
import {
  EligibleUserRoleMapper,
  sortEligibleUsers,
} from './mappers/eligible-user-role.mapper.js';
import type { EligibleUserDomain, EligibleUserDto } from './handover.types.js';

@Injectable()
export class HandoverEligibleUsersService {
  private readonly mapper = new EligibleUserRoleMapper();

  constructor(
    private readonly users: HandoverEligibleUsersRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async list(user: AuthenticatedUser): Promise<EligibleUserDto[]> {
    assertChairman(user);
    const rows = sortEligibleUsers(withoutGuards(await this.users.listEligible()));
    const data = this.mapper.mapList(user.role, rows);
    await this.audit.record({
      actorId: user.id,
      action: 'HANDOVER_ELIGIBLE_USERS_VIEWED',
      resource: 'handover/eligible-users',
      metadata: { count: data.length },
    });
    return data;
  }
}

function withoutGuards(rows: EligibleUserDomain[]): EligibleUserDomain[] {
  return rows.filter((row) => row.role !== Role.GUARD);
}
