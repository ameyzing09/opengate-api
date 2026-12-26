import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { assertBookingWindow } from './amenity-booking.rules.js';
import type { AmenityDomain } from './amenities.types.js';

const amenity: AmenityDomain = {
  id: 'a1',
  name: 'Court',
  description: null,
  location: null,
  openMinute: 360,
  closeMinute: 1320,
  slotDurationMinutes: 60,
  maxBookingHours: 4,
  maxAdvanceDays: 30,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('assertBookingWindow', () => {
  const now = new Date('2026-12-27T00:00:00.000Z');

  it('accepts a future slot inside IST hours', () => {
    expect(() =>
      assertBookingWindow(
        amenity,
        new Date('2026-12-28T04:30:00.000Z'),
        new Date('2026-12-28T06:30:00.000Z'),
        now,
      ),
    ).not.toThrow();
  });

  it('rejects inactive amenities and inverted ranges', () => {
    expect(() =>
      assertBookingWindow(
        { ...amenity, isActive: false },
        new Date('2026-12-28T04:30:00.000Z'),
        new Date('2026-12-28T06:30:00.000Z'),
        now,
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      assertBookingWindow(
        amenity,
        new Date('2026-12-28T06:30:00.000Z'),
        new Date('2026-12-28T04:30:00.000Z'),
        now,
      ),
    ).toThrow(BadRequestException);
  });
});
