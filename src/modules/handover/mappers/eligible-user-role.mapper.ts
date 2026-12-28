import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type { EligibleUserDomain, EligibleUserDto } from '../handover.types.js';

const COMMITTEE = new Set<Role>([
  Role.CHAIRMAN,
  Role.SECRETARY,
  Role.TREASURER,
]);

function denyRestricted(): never {
  throw new ForbiddenException('Insufficient role for this resource');
}

export function sortEligibleUsers(
  rows: EligibleUserDomain[],
): EligibleUserDomain[] {
  return [...rows].sort(compareEligibleUsers);
}

export class EligibleUserRoleMapper extends BaseRoleMapper<
  EligibleUserDomain,
  EligibleUserDto
> {
  override mapForRole(role: Role, domain: EligibleUserDomain): EligibleUserDto {
    if (role !== Role.CHAIRMAN) {
      denyRestricted();
    }
    return super.mapForRole(role, domain);
  }

  mapList(role: Role, items: EligibleUserDomain[]): EligibleUserDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  protected forCommittee(domain: EligibleUserDomain): EligibleUserDto {
    return projectEligibleUser(domain);
  }

  protected forGuard(): EligibleUserDto {
    denyRestricted();
  }

  protected forResident(): EligibleUserDto {
    denyRestricted();
  }
}

function compareEligibleUsers(
  a: EligibleUserDomain,
  b: EligibleUserDomain,
): number {
  const group = groupRank(a.role) - groupRank(b.role);
  if (group !== 0) {
    return group;
  }
  const name = a.displayName.localeCompare(b.displayName, 'en', {
    sensitivity: 'base',
  });
  if (name !== 0) {
    return name;
  }
  return a.id.localeCompare(b.id);
}

function groupRank(role: Role): number {
  if (COMMITTEE.has(role)) {
    return 0;
  }
  return role === Role.RESIDENT ? 1 : 2;
}

function projectEligibleUser(domain: EligibleUserDomain): EligibleUserDto {
  if (domain.role === Role.GUARD) {
    denyRestricted();
  }
  return {
    id: domain.id,
    displayName: domain.displayName,
    role: domain.role,
    flatLabel: toFlatLabel(domain.wing, domain.flatNumber),
  };
}

function toFlatLabel(wing: string | null, flatNumber: string | null): string | null {
  if (!wing || !flatNumber) {
    return null;
  }
  return `${wing}-${flatNumber}`;
}
