import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type {
  FamilyInviteDomain,
  FamilyInviteDto,
  RegistrationRequestDomain,
  RegistrationRequestDto,
} from '../onboarding.types.js';

function denyRestricted(): never {
  throw new ForbiddenException('Insufficient role for this resource');
}

export class OnboardingRoleMapper extends BaseRoleMapper<
  RegistrationRequestDomain,
  RegistrationRequestDto
> {
  override mapForRole(
    role: Role,
    domain: RegistrationRequestDomain,
  ): RegistrationRequestDto {
    if (role !== Role.CHAIRMAN && role !== Role.SECRETARY) {
      denyRestricted();
    }
    return super.mapForRole(role, domain);
  }

  mapRequestList(
    role: Role,
    items: RegistrationRequestDomain[],
  ): RegistrationRequestDto[] {
    if (role !== Role.CHAIRMAN && role !== Role.SECRETARY) {
      denyRestricted();
    }
    return items.map((item) => this.mapForRole(role, item));
  }

  mapFamilyInvite(role: Role, domain: FamilyInviteDomain): FamilyInviteDto {
    if (role !== Role.RESIDENT) {
      denyRestricted();
    }
    return {
      id: domain.id,
      maxUses: domain.maxUses,
      usesCount: domain.usesCount,
      expiresAt: domain.expiresAt.toISOString(),
      revokedAt: domain.revokedAt?.toISOString() ?? null,
      createdAt: domain.createdAt.toISOString(),
    };
  }

  mapFamilyList(role: Role, items: FamilyInviteDomain[]): FamilyInviteDto[] {
    if (role !== Role.RESIDENT) {
      denyRestricted();
    }
    return items.map((item) => this.mapFamilyInvite(role, item));
  }

  protected forCommittee(
    domain: RegistrationRequestDomain,
  ): RegistrationRequestDto {
    return {
      id: domain.id,
      flatId: domain.flatId,
      wing: domain.wing,
      flatNumber: domain.flatNumber,
      displayName: domain.displayName,
      phone: domain.phone,
      email: domain.email,
      residentType: domain.residentType,
      status: domain.status,
      rejectionReason: domain.rejectionReason,
      reviewedAt: domain.reviewedAt?.toISOString() ?? null,
      createdAt: domain.createdAt.toISOString(),
    };
  }

  protected forGuard(): RegistrationRequestDto {
    denyRestricted();
  }

  protected forResident(): RegistrationRequestDto {
    denyRestricted();
  }
}
