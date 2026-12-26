import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AmenityBookingStatus } from '../../common/enums/amenity-booking-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { AmenityBookingService } from './amenity-booking.service.js';
import type { AmenityBookingsRepository } from './amenity-bookings.repository.js';
import type { AmenitiesRepository } from './amenities.repository.js';
import { AmenitiesService } from './amenities.service.js';
import type { AmenityBookingDomain, AmenityDomain } from './amenities.types.js';

const FLAT = '11111111-1111-4111-8111-111111111111';

function user(role: Role, flatId: string | null = FLAT): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

const amenity: AmenityDomain = {
  id: 'a1',
  name: 'Clubhouse Hall',
  description: null,
  location: 'Podium',
  openMinute: 360,
  closeMinute: 1320,
  slotDurationMinutes: 60,
  maxBookingHours: 4,
  maxAdvanceDays: 30,
  isActive: true,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-01T00:00:00Z'),
};

const booking: AmenityBookingDomain = {
  id: 'b1',
  amenityId: 'a1',
  flatId: FLAT,
  wing: 'A',
  flatNumber: '101',
  bookedByUserId: 'u1',
  startsAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
  endsAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000),
  purpose: 'Party',
  status: AmenityBookingStatus.CONFIRMED,
  cancelledByUserId: null,
  cancelReason: null,
  createdAt: new Date(),
  viewerFlatId: FLAT,
};

describe('AmenitiesService', () => {
  it('lists active amenities for residents', async () => {
    const repo = {
      list: vi.fn().mockResolvedValue([amenity]),
    };
    const audit = { record: vi.fn() };
    const service = new AmenitiesService(
      repo as unknown as AmenitiesRepository,
      audit,
    );
    const rows = await service.list(user(Role.RESIDENT), false);
    expect(rows).toHaveLength(1);
    expect(repo.list).toHaveBeenCalledWith(false);
  });

  it('forbids residents from includeInactive', async () => {
    const service = new AmenitiesService(
      { list: vi.fn() } as unknown as AmenitiesRepository,
      { record: vi.fn() },
    );
    await expect(service.list(user(Role.RESIDENT), true)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('creates an amenity and audits', async () => {
    const repo = { create: vi.fn().mockResolvedValue(amenity) };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new AmenitiesService(
      repo as unknown as AmenitiesRepository,
      audit,
    );
    await service.create(user(Role.CHAIRMAN, null), {
      name: 'Clubhouse Hall',
      openMinute: 360,
      closeMinute: 1320,
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AMENITY_CREATED' }),
    );
  });
});

describe('AmenityBookingService', () => {
  it('maps calendar rows through the privacy wall', async () => {
    const amenities = { findById: vi.fn().mockResolvedValue(amenity) };
    const bookings = {
      listConfirmedOnDay: vi.fn().mockResolvedValue([
        { ...booking, flatId: 'other', viewerFlatId: FLAT, purpose: 'Secret' },
      ]),
    };
    const service = new AmenityBookingService(
      amenities as unknown as AmenitiesRepository,
      bookings as unknown as AmenityBookingsRepository,
      { record: vi.fn() },
    );
    const rows = await service.listDay(user(Role.RESIDENT), 'a1', '2026-12-28');
    expect(rows[0]?.isOwnFlat).toBe(false);
    expect(rows[0]).not.toHaveProperty('purpose');
    expect(rows[0]).not.toHaveProperty('flatNumber');
  });

  it('rejects GUARD on my-flat via missing resident flat', async () => {
    const service = new AmenityBookingService(
      {} as AmenitiesRepository,
      {} as AmenityBookingsRepository,
      { record: vi.fn() },
    );
    await expect(service.listMyFlat(user(Role.GUARD, null))).rejects.toThrow(
      ForbiddenException,
    );
  });
});
