import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  RegistrationRequestStatus,
  RegistrationResidentType,
} from '../../../common/enums/onboarding.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import type { RegistrationRequestDomain } from '../onboarding.types.js';
import { OnboardingRoleMapper } from './onboarding-role.mapper.js';

const mapper = new OnboardingRoleMapper();

const request: RegistrationRequestDomain = {
  id: 'r1',
  flatId: 'f1',
  wing: 'B',
  flatNumber: '304',
  displayName: 'Ravi',
  phone: '+919876543210',
  email: 'ravi@example.com',
  passwordHash: 'secret-hash',
  residentType: RegistrationResidentType.OWNER,
  status: RegistrationRequestStatus.PENDING,
  rejectionReason: null,
  reviewedByUserId: null,
  reviewedAt: null,
  createdAt: new Date('2026-12-30T00:00:00.000Z'),
};

describe('OnboardingRoleMapper', () => {
  it('projects committee request DTOs without passwordHash', () => {
    const dto = mapper.mapForRole(Role.SECRETARY, request);
    expect(dto.displayName).toBe('Ravi');
    expect(JSON.stringify(dto)).not.toMatch(/passwordHash|secret-hash/);
  });

  it.each([Role.GUARD, Role.RESIDENT, Role.TREASURER])(
    'fails closed for %s on registration requests',
    (role) => {
      expect(() => mapper.mapForRole(role, request)).toThrow(ForbiddenException);
    },
  );

  it('lists family invites for residents without codeHash', () => {
    const dto = mapper.mapFamilyInvite(Role.RESIDENT, {
      id: 'i1',
      flatId: 'f1',
      maxUses: 4,
      usesCount: 1,
      expiresAt: new Date('2026-12-31T00:00:00.000Z'),
      revokedAt: null,
      createdAt: new Date('2026-12-30T00:00:00.000Z'),
    });
    expect(dto.id).toBe('i1');
    expect(JSON.stringify(dto)).not.toMatch(/codeHash/);
  });
});
