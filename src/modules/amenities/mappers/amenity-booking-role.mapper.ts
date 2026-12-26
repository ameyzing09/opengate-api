import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type {
  AmenityBookingDomain,
  AmenityBookingDto,
} from '../amenities.types.js';

export class AmenityBookingRoleMapper extends BaseRoleMapper<
  AmenityBookingDomain,
  AmenityBookingDto
> {
  mapList(role: Role, items: AmenityBookingDomain[]): AmenityBookingDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  protected forCommittee(domain: AmenityBookingDomain): AmenityBookingDto {
    return this.withFlat(domain, domain.flatId === domain.viewerFlatId);
  }

  protected forGuard(): AmenityBookingDto {
    throw new ForbiddenException('Guards cannot access amenity bookings');
  }

  /**
   * Calendar privacy wall: other flats expose occupancy only — never
   * wing, flatNumber, purpose, or the booking resident.
   */
  protected forResident(domain: AmenityBookingDomain): AmenityBookingDto {
    const isOwnFlat = domain.flatId === domain.viewerFlatId;
    if (!isOwnFlat) {
      return {
        id: domain.id,
        amenityId: domain.amenityId,
        startsAt: domain.startsAt.toISOString(),
        endsAt: domain.endsAt.toISOString(),
        status: domain.status,
        isOwnFlat: false,
      };
    }
    return this.withFlat(domain, true);
  }

  private withFlat(
    domain: AmenityBookingDomain,
    isOwnFlat: boolean,
  ): AmenityBookingDto {
    return {
      id: domain.id,
      amenityId: domain.amenityId,
      startsAt: domain.startsAt.toISOString(),
      endsAt: domain.endsAt.toISOString(),
      status: domain.status,
      isOwnFlat,
      wing: domain.wing,
      flatNumber: domain.flatNumber,
      purpose: domain.purpose,
    };
  }
}
