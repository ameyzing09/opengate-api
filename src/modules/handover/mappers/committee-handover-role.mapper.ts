import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type {
  CommitteeHandoverDomain,
  CommitteeHandoverDto,
} from '../handover.types.js';

function denyRestricted(): never {
  throw new ForbiddenException('Insufficient role for this resource');
}

export class CommitteeHandoverRoleMapper extends BaseRoleMapper<
  CommitteeHandoverDomain,
  CommitteeHandoverDto
> {
  override mapForRole(
    role: Role,
    domain: CommitteeHandoverDomain,
  ): CommitteeHandoverDto {
    if (role === Role.GUARD || role === Role.RESIDENT) {
      denyRestricted();
    }
    return super.mapForRole(role, domain);
  }

  mapList(
    role: Role,
    items: CommitteeHandoverDomain[],
  ): CommitteeHandoverDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  protected forCommittee(
    domain: CommitteeHandoverDomain,
  ): CommitteeHandoverDto {
    return {
      id: domain.id,
      roleTransferred: domain.roleTransferred,
      fromUserId: domain.fromUserId,
      toUserId: domain.toUserId,
      initiatedByUserId: domain.initiatedByUserId,
      handoverNote: domain.handoverNote,
      effectiveAt: domain.effectiveAt.toISOString(),
    };
  }

  protected forGuard(): CommitteeHandoverDto {
    denyRestricted();
  }

  protected forResident(): CommitteeHandoverDto {
    denyRestricted();
  }
}
