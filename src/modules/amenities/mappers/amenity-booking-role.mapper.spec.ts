import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AmenityBookingStatus } from '../../../common/enums/amenity-booking-status.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import type { AmenityBookingDomain } from '../amenities.types.js';
import { AmenityBookingRoleMapper } from './amenity-booking-role.mapper.js';

const otherFlat: AmenityBookingDomain = {
  id: 'b1',
  amenityId: 'a1',
  flatId: 'flat-b',
  wing: 'B',
  flatNumber: '304',
  bookedByUserId: 'user-b',
  startsAt: new Date('2026-12-28T04:30:00.000Z'),
  endsAt: new Date('2026-12-28T06:30:00.000Z'),
  purpose: 'Birthday',
  status: AmenityBookingStatus.CONFIRMED,
  cancelledByUserId: null,
  cancelReason: null,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  viewerFlatId: 'flat-a',
};

describe('AmenityBookingRoleMapper privacy wall', () => {
  it('hides other flats identity from residents', () => {
    const dto = new AmenityBookingRoleMapper().mapForRole(Role.RESIDENT, otherFlat);
    expect(dto).toEqual({
      id: 'b1',
      amenityId: 'a1',
      startsAt: otherFlat.startsAt.toISOString(),
      endsAt: otherFlat.endsAt.toISOString(),
      status: AmenityBookingStatus.CONFIRMED,
      isOwnFlat: false,
    });
    expect(JSON.stringify(dto)).not.toMatch(/304|Birthday|user-b|flat-b/);
  });

  it('shows wing, flatNumber and purpose for own flat and committee', () => {
    const mapper = new AmenityBookingRoleMapper();
    const own = { ...otherFlat, viewerFlatId: 'flat-b' };
    expect(mapper.mapForRole(Role.RESIDENT, own)).toMatchObject({
      isOwnFlat: true,
      wing: 'B',
      flatNumber: '304',
      purpose: 'Birthday',
    });
    expect(mapper.mapForRole(Role.SECRETARY, otherFlat)).toMatchObject({
      wing: 'B',
      flatNumber: '304',
      purpose: 'Birthday',
    });
  });

  it('fails closed for GUARD', () => {
    expect(() =>
      new AmenityBookingRoleMapper().mapForRole(Role.GUARD, otherFlat),
    ).toThrow(ForbiddenException);
  });
});
