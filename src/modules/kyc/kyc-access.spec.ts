import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import {
  resolveKycFlatId,
  scopedListFlatId,
} from './kyc-access.js';

const FLAT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

function user(
  role: Role,
  flatId: string | null = FLAT,
): AuthenticatedUser {
  return {
    id: 'u1',
    role,
    flatId,
    displayName: 'U',
    preferredLocale: 'en',
  };
}

describe('kyc-access flat scoping', () => {
  it('404s when a resident lists another flatId', () => {
    expect(() => scopedListFlatId(user(Role.RESIDENT), OTHER)).toThrow(
      NotFoundException,
    );
    expect(scopedListFlatId(user(Role.RESIDENT), undefined)).toBe(FLAT);
    expect(scopedListFlatId(user(Role.RESIDENT), FLAT)).toBe(FLAT);
  });

  it('404s when a resident mutates another flatId', () => {
    expect(() => resolveKycFlatId(user(Role.RESIDENT), OTHER)).toThrow(
      NotFoundException,
    );
  });

  it('forbids GUARD and TREASURER', () => {
    expect(() => scopedListFlatId(user(Role.GUARD, null), FLAT)).toThrow(
      ForbiddenException,
    );
    expect(() => scopedListFlatId(user(Role.TREASURER), FLAT)).toThrow(
      ForbiddenException,
    );
  });
});
