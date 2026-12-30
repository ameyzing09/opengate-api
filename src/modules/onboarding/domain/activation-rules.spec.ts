import { describe, expect, it } from 'vitest';
import {
  assertFamilyInviteUsable,
  assertFlatInviteUsable,
  clampFamilyMaxUses,
} from './activation-rules.js';

const NOW = new Date('2026-12-30T12:00:00.000Z');

describe('invite and family activation rules', () => {
  it('accepts an unused unexpired unrevoked flat invite', () => {
    expect(() =>
      assertFlatInviteUsable(
        {
          expiresAt: new Date('2026-12-31T12:00:00.000Z'),
          usedAt: null,
          revokedAt: null,
        },
        NOW,
      ),
    ).not.toThrow();
  });

  it('rejects used, revoked, or expired flat invites', () => {
    const base = {
      expiresAt: new Date('2026-12-31T12:00:00.000Z'),
      usedAt: null as Date | null,
      revokedAt: null as Date | null,
    };
    expect(() =>
      assertFlatInviteUsable({ ...base, usedAt: NOW }, NOW),
    ).toThrow(/used/i);
    expect(() =>
      assertFlatInviteUsable({ ...base, revokedAt: NOW }, NOW),
    ).toThrow(/revoked/i);
    expect(() =>
      assertFlatInviteUsable(
        { ...base, expiresAt: new Date('2026-12-29T12:00:00.000Z') },
        NOW,
      ),
    ).toThrow(/expired/i);
  });

  it('rejects family invites at max uses and clamps maxUses to 1..6', () => {
    expect(clampFamilyMaxUses(undefined)).toBe(4);
    expect(clampFamilyMaxUses(0)).toBe(1);
    expect(clampFamilyMaxUses(9)).toBe(6);
    expect(() =>
      assertFamilyInviteUsable(
        {
          expiresAt: new Date('2026-12-31T12:00:00.000Z'),
          revokedAt: null,
          usesCount: 4,
          maxUses: 4,
        },
        NOW,
      ),
    ).toThrow(/uses/i);
  });
});
