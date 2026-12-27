import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OccupancyStatus } from '../../common/enums/occupancy-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { DirectoryMutateService } from './directory-mutate.service.js';
import type { DirectoryRepository } from './directory.repository.js';
import { DirectoryService } from './directory.service.js';
import type { FlatDirectoryDetailDomain } from './directory.types.js';
import { FlatMemberRelation } from '../../common/enums/directory.enum.js';

const FLAT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

function user(role: Role, flatId: string | null = FLAT): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

const detail: FlatDirectoryDetailDomain = {
  id: FLAT,
  wing: 'B',
  flatNumber: '304',
  occupancyStatus: OccupancyStatus.OCCUPIED,
  members: [
    {
      id: 'm1',
      flatId: FLAT,
      fullName: 'Asha',
      relation: FlatMemberRelation.OWNER,
      phone: '9800000001',
      isPrimaryContact: true,
      isEmergencyContact: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
  pets: [],
  emergencyContacts: [],
};

function setup() {
  const repo = {
    findDetail: vi.fn().mockResolvedValue(detail),
    listFlats: vi.fn().mockResolvedValue([
      {
        id: FLAT,
        wing: 'B',
        flatNumber: '304',
        occupancyStatus: OccupancyStatus.OCCUPIED,
        memberCount: 1,
        petCount: 0,
        activeTenantCount: 0,
      },
    ]),
    createMember: vi.fn().mockResolvedValue(detail.members[0]),
    findMember: vi.fn().mockResolvedValue(detail.members[0]),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  return {
    repo,
    audit,
    service: new DirectoryService(repo as unknown as DirectoryRepository),
    mutate: new DirectoryMutateService(
      repo as unknown as DirectoryRepository,
      audit,
    ),
  };
}

describe('DirectoryService', () => {
  it('returns the resident own flat directory', async () => {
    const { service } = setup();
    const dto = await service.myFlat(user(Role.RESIDENT));
    expect(dto.flatNumber).toBe('304');
    expect(dto.members[0]?.phone).toBe('9800000001');
  });

  it('lets the secretary list flats', async () => {
    const { service } = setup();
    const rows = await service.listFlats(user(Role.SECRETARY, null), {});
    expect(rows[0]?.memberCount).toBe(1);
  });

  it('forbids treasurer and guard from listing flats', async () => {
    const { service } = setup();
    await expect(
      service.listFlats(user(Role.TREASURER), {}),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.getFlat(user(Role.GUARD, null), FLAT)).rejects.toThrow(
      ForbiddenException,
    );
  });
});

describe('DirectoryMutateService', () => {
  it('records DIRECTORY_UPDATED without phone numbers', async () => {
    const { mutate, audit } = setup();
    await mutate.addMember(user(Role.RESIDENT), FLAT, {
      fullName: 'Asha',
      relation: FlatMemberRelation.OWNER,
      phone: '9800000001',
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DIRECTORY_UPDATED',
        metadata: { flatId: FLAT, entityType: 'member', action: 'CREATE' },
      }),
    );
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('9800000001');
  });

  it('hides another flat from a resident', async () => {
    const { mutate } = setup();
    await expect(
      mutate.addMember(user(Role.RESIDENT), OTHER, {
        fullName: 'Asha',
        relation: FlatMemberRelation.OWNER,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('forbids guards from mutating members', async () => {
    const { mutate } = setup();
    await expect(
      mutate.addMember(user(Role.GUARD, null), FLAT, {
        fullName: 'Asha',
        relation: FlatMemberRelation.OWNER,
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
