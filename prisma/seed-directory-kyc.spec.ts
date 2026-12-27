import { describe, expect, it } from 'vitest';
import { seedLeaseWindow } from './seed-directory-kyc.js';

describe('seedLeaseWindow', () => {
  it('ends 12 days after the IST calendar day', () => {
    const window = seedLeaseWindow(new Date('2026-12-27T10:00:00.000Z'));
    expect(window.leaseEndDate.toISOString().slice(0, 10)).toBe('2027-01-08');
  });
});
