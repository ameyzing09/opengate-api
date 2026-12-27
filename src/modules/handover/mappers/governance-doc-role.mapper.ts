import { ForbiddenException } from '@nestjs/common';
import { GovernanceDocVisibility } from '../../../common/enums/governance.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import { isoDate } from '../../../common/time/ist-date.js';
import type { GovernanceDocDomain, GovernanceDocDto } from '../handover.types.js';

function denyGuard(): never {
  throw new ForbiddenException('Insufficient role for this resource');
}

export class GovernanceDocRoleMapper extends BaseRoleMapper<
  GovernanceDocDomain,
  GovernanceDocDto
> {
  override mapForRole(
    role: Role,
    domain: GovernanceDocDomain,
  ): GovernanceDocDto {
    if (role === Role.GUARD) {
      denyGuard();
    }
    return super.mapForRole(role, domain);
  }

  mapList(role: Role, items: GovernanceDocDomain[]): GovernanceDocDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  protected forCommittee(domain: GovernanceDocDomain): GovernanceDocDto {
    return projectDoc(domain);
  }

  protected forGuard(): GovernanceDocDto {
    denyGuard();
  }

  protected forResident(domain: GovernanceDocDomain): GovernanceDocDto {
    if (
      domain.visibility === GovernanceDocVisibility.COMMITTEE_ONLY ||
      domain.isArchived
    ) {
      denyGuard();
    }
    return projectDoc(domain);
  }
}

function projectDoc(domain: GovernanceDocDomain): GovernanceDocDto {
  return {
    id: domain.id,
    title: domain.title,
    category: domain.category,
    visibility: domain.visibility,
    fileName: domain.fileName,
    mimeType: domain.mimeType,
    sizeBytes: domain.sizeBytes,
    notes: domain.notes,
    documentDate: domain.documentDate ? isoDate(domain.documentDate) : null,
    isArchived: domain.isArchived,
    createdAt: domain.createdAt.toISOString(),
  };
}
