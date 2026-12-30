import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AmenityBookingStatus } from '../../common/enums/amenity-booking-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { AmenityBookingService } from './amenity-booking.service.js';
import type { AmenityBookingsRepository } from './amenity-bookings.repository.js';
import type { AmenitiesRepository } from './amenities.repository.js';
import { AmenitiesService } from './amenities.service.js';
import type { AmenityBookingDomain, AmenityDomain } from './amenities.types.js';

const FLAT = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-12-27T00:00:00.000Z');
const SLOT_START = '2026-12-28T04:30:00.000Z';
const SLOT_END = '2026-12-28T06:30:00.000Z';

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
  startsAt: new Date(SLOT_START),
  endsAt: new Date(SLOT_END),
  purpose: 'Party',
  status: AmenityBookingStatus.CONFIRMED,
  cancelledByUserId: null,
  cancelReason: null,
  createdAt: new Date(),
  viewerFlatId: FLAT,
};

function bookingService(
  amenityOverride?: Partial<AmenityDomain>,
  bookingsImpl?: Partial<AmenityBookingsRepository>,
) {
  const amenities = {
    findById: vi.fn().mockResolvedValue({ ...amenity, ...amenityOverride }),
  };
  const bookings = {
    create: vi.fn().mockResolvedValue(booking),
    findById: vi.fn().mockResolvedValue(booking),
    cancel: vi.fn().mockResolvedValue({
      ...booking,
      status: AmenityBookingStatus.CANCELLED,
    }),
    ...bookingsImpl,
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new AmenityBookingService(
    amenities as unknown as AmenitiesRepository,
    bookings as unknown as AmenityBookingsRepository,
    audit,
  );
  return { service, amenities, bookings, audit };
}

describe('AmenitiesService', () => {
  it('lists active amenities for residents', async () => {
    const repo = { list: vi.fn().mockResolvedValue([amenity]) };
    const service = new AmenitiesService(repo as unknown as AmenitiesRepository, {
      record: vi.fn(),
    });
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
});

describe('AmenityBookingService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const validDto = { startsAt: SLOT_START, endsAt: SLOT_END, purpose: 'Meet' };

  it.each([
  ['endsAt <= startsAt', { startsAt: SLOT_END, endsAt: SLOT_START }, 'startsAt must be before endsAt'],
    [
      'past startsAt',
      { startsAt: '2026-12-26T04:30:00.000Z', endsAt: '2026-12-26T06:30:00.000Z' },
      'startsAt must be in the future',
    ],
    [
      'duration over maxBookingHours',
      { startsAt: SLOT_START, endsAt: '2026-12-28T09:30:00.000Z' },
      'Booking exceeds maxBookingHours',
    ],
    [
      'beyond maxAdvanceDays',
      { startsAt: '2027-02-01T04:30:00.000Z', endsAt: '2027-02-01T06:30:00.000Z' },
      'Booking is beyond maxAdvanceDays',
    ],
    [
      'outside openMinute..closeMinute',
      { startsAt: '2026-12-28T20:30:00.000Z', endsAt: '2026-12-28T22:30:00.000Z' },
      'Booking is outside amenity hours',
    ],
  ] as const)('rejects booking when %s', async (_label, dto, message) => {
    const { service, bookings } = bookingService();
    vi.setSystemTime(NOW);
    await expect(
      service.create(user(Role.RESIDENT), 'a1', { ...validDto, ...dto }),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof BadRequestException && err.message === message,
    );
    expect(bookings.create).not.toHaveBeenCalled();
  });

  it('rejects inactive amenity', async () => {
    const { service, bookings } = bookingService({ isActive: false });
    vi.setSystemTime(NOW);
    await expect(service.create(user(Role.RESIDENT), 'a1', validDto)).rejects.toThrow(
      BadRequestException,
    );
    expect(bookings.create).not.toHaveBeenCalled();
  });

  it('surfaces repository 23P01 as 409 BOOKING_SLOT_CONFLICT', async () => {
    const slotConflict = mapPrismaError(
      new Error('amenity_bookings_no_overlap_excl 23P01'),
    ) as ConflictException;
    const { service } = bookingService(undefined, {
      create: vi.fn().mockRejectedValue(slotConflict),
    });
    vi.setSystemTime(NOW);
    await expect(service.create(user(Role.RESIDENT), 'a1', validDto)).rejects.toBe(
      slotConflict,
    );
    expect(slotConflict.getStatus()).toBe(409);
  });

  it('cancel audits AMENITY_BOOKING_CANCELLED', async () => {
    vi.setSystemTime(NOW);
    const futureStart = new Date(NOW.getTime() + 48 * 60 * 60 * 1000);
    const futureEnd = new Date(futureStart.getTime() + 2 * 60 * 60 * 1000);
    const { service, audit, bookings } = bookingService(undefined, {
      findById: vi.fn().mockResolvedValue({
        ...booking,
        startsAt: futureStart,
        endsAt: futureEnd,
      }),
    });
    await service.cancel(user(Role.RESIDENT), 'b1', {});
    expect(bookings.cancel).toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AMENITY_BOOKING_CANCELLED' }),
    );
  });
});