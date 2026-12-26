import { ForbiddenException } from '@nestjs/common';
import type { AmenityDomain, AmenityDto } from '../amenities.types.js';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';

export class AmenityRoleMapper extends BaseRoleMapper<AmenityDomain, AmenityDto> {
  mapList(role: Role, items: AmenityDomain[]): AmenityDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  protected forCommittee(domain: AmenityDomain): AmenityDto {
    return this.project(domain);
  }

  protected forGuard(): AmenityDto {
    throw new ForbiddenException('Guards cannot access amenities');
  }

  protected forResident(domain: AmenityDomain): AmenityDto {
    return this.project(domain);
  }

  private project(domain: AmenityDomain): AmenityDto {
    return {
      id: domain.id,
      name: domain.name,
      description: domain.description,
      location: domain.location,
      openMinute: domain.openMinute,
      closeMinute: domain.closeMinute,
      slotDurationMinutes: domain.slotDurationMinutes,
      maxBookingHours: domain.maxBookingHours,
      maxAdvanceDays: domain.maxAdvanceDays,
      isActive: domain.isActive,
      createdAt: domain.createdAt.toISOString(),
      updatedAt: domain.updatedAt.toISOString(),
    };
  }
}
