import { BadRequestException } from '@nestjs/common';
import type { AmenityDomain } from './amenities.types.js';
import {
  durationMinutes,
  istDateStamp,
  istMinutesOfDay,
} from './amenity-time.util.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function assertBookingWindow(
  amenity: AmenityDomain,
  startsAt: Date,
  endsAt: Date,
  now = new Date(),
): void {
  if (!amenity.isActive) {
    throw new BadRequestException({
      code: 'AMENITY_INACTIVE',
      message: 'Amenity is not available for booking',
    });
  }
  if (!(startsAt < endsAt)) {
    throw new BadRequestException('startsAt must be before endsAt');
  }
  if (!(startsAt > now)) {
    throw new BadRequestException('startsAt must be in the future');
  }
  const minutes = durationMinutes(startsAt, endsAt);
  if (minutes > amenity.maxBookingHours * 60) {
    throw new BadRequestException('Booking exceeds maxBookingHours');
  }
  if (minutes < amenity.slotDurationMinutes) {
    throw new BadRequestException('Booking is shorter than one slot');
  }
  const latest = new Date(now.getTime() + amenity.maxAdvanceDays * DAY_MS);
  if (startsAt > latest) {
    throw new BadRequestException('Booking is beyond maxAdvanceDays');
  }
  assertOpenHours(amenity, startsAt, endsAt);
}

function assertOpenHours(
  amenity: AmenityDomain,
  startsAt: Date,
  endsAt: Date,
): void {
  if (istDateStamp(startsAt) !== istDateStamp(new Date(endsAt.getTime() - 1))) {
    throw new BadRequestException('Booking must stay within one IST day');
  }
  const startMin = istMinutesOfDay(startsAt);
  const endMin = istMinutesOfDay(endsAt);
  const endsAtClose = endMin === 0 && amenity.closeMinute === 1440;
  if (startMin < amenity.openMinute || (!endsAtClose && endMin > amenity.closeMinute)) {
    throw new BadRequestException('Booking is outside amenity hours');
  }
  if (endMin !== 0 && endMin <= startMin) {
    throw new BadRequestException('Booking is outside amenity hours');
  }
}
