import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { FamilyInviteService } from './family-invite.service.js';
import type { InviteRepository } from './invite.repository.js';
import type { OnboardingFlatRepository } from './onboarding-flat.repository.js';
import { RegistrationService } from './registration.service.js';
import type { RegistrationRepository } from './registration.repository.js';
import type { RegistrationReviewService } from './registration-review.service.js';
import type { SocietyConfigRepository } from './society-config.repository.js';
import { StructureService } from './structure.service.js';
import type { OnboardingFlatRepository as FlatRepo } from './onboarding-flat.repository.js';

function user(role: Role, flatId: string | null = 'flat-1'): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

describe('Onboarding services RBAC', () => {
  it('lists registration requests for secretary and 403s a guard mapper path', async () => {
    const requests = {
      list: vi.fn().mockResolvedValue([]),
    };
    const service = new RegistrationService(
      {} as SocietyConfigRepository,
      {} as OnboardingFlatRepository,
      requests as unknown as RegistrationRepository,
      {} as RegistrationReviewService,
    );
    await expect(service.list(user(Role.SECRETARY))).resolves.toEqual([]);
    await expect(service.list(user(Role.GUARD))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.list(user(Role.TREASURER))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('lets a resident create a family invite for their own flat', async () => {
    const invites = {
      createFamilyInvite: vi.fn().mockResolvedValue({
        id: 'inv1',
        flatId: 'flat-1',
        maxUses: 4,
        usesCount: 0,
        expiresAt: new Date(),
        revokedAt: null,
        createdAt: new Date(),
      }),
    };
    const flats = {
      findById: vi.fn().mockResolvedValue({
        id: 'flat-1',
        wing: 'B',
        flatNumber: '304',
      }),
    };
    const config = {
      find: vi.fn().mockResolvedValue({
        publicBaseUrl: 'http://localhost:8080',
        societyCode: 'OPENGATE1',
      }),
    };
    const service = new FamilyInviteService(
      invites as unknown as InviteRepository,
      flats as unknown as OnboardingFlatRepository,
      config as unknown as SocietyConfigRepository,
    );
    const created = await service.create(user(Role.RESIDENT), 4);
    expect(created.rawCode).toHaveLength(8);
    expect(created.familyQrPayload.startsWith('OPENGATE:FAMILY:v1:')).toBe(true);
    await expect(service.create(user(Role.GUARD, null))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('previews generated structure counts against existing flats', async () => {
    const flats = {
      existingKeys: vi.fn().mockResolvedValue(new Set(['A|101'])),
    };
    const service = new StructureService(
      flats as unknown as FlatRepo,
      { record: vi.fn() },
    );
    const preview = await service.preview({
      wings: ['A'],
      startFloor: 1,
      endFloor: 1,
      flatsPerFloor: 2,
      pattern: 'FLOOR_UNIT',
    });
    expect(preview.totalCount).toBe(2);
    expect(preview.existingCount).toBe(1);
    expect(preview.newCount).toBe(1);
  });
});
