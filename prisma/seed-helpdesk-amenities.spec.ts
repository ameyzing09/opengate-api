import { describe, expect, it } from 'vitest';
import { seedClubhouseWindow } from './seed-helpdesk-amenities.js';

describe('seedClubhouseWindow', () => {
  it('books 10:00–12:00 IST two days ahead of the given instant', () => {
    const window = seedClubhouseWindow(new Date('2026-12-27T10:00:00.000Z'));
    expect(window.startsAt.toISOString()).toBe('2026-12-29T04:30:00.000Z');
    expect(window.endsAt.toISOString()).toBe('2026-12-29T06:30:00.000Z');
  });

  it('rolls the IST calendar date after 18:30 UTC', () => {
    const window = seedClubhouseWindow(new Date('2026-12-27T19:00:00.000Z'));
    expect(window.startsAt.toISOString()).toBe('2026-12-30T04:30:00.000Z');
    expect(window.endsAt.toISOString()).toBe('2026-12-30T06:30:00.000Z');
  });

  it('rolls over month and year boundaries', () => {
    const window = seedClubhouseWindow(new Date('2026-12-31T19:00:00.000Z'));
    expect(window.startsAt.toISOString()).toBe('2027-01-03T04:30:00.000Z');
    expect(window.endsAt.toISOString()).toBe('2027-01-03T06:30:00.000Z');
  });
});
