import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OccupancyStatus } from '../../common/enums/occupancy-status.enum.js';
import {
  FlatMemberRelation,
  PetSpecies,
} from '../../common/enums/directory.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { DirectoryMutateService } from './directory-mutate.service.js';
import type { DirectoryRepository } from './directory.repository.js';
import { DirectoryService } from './directory.service.js';
import type { FlatDirectoryDetailDomain } from './directory.types.js';
import { FlatDirectoryRoleMapper } from './mappers/flat-directory-role.mapper.js';

const FLAT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const PHONE = '9800000001';

function user(role: Role, flatId: string | null = FLAT): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

const pet = {
  id: 'p1',
  flatId: FLAT,
  name: 'Bruno',
  species: PetSpecies.DOG,
  breed: null,
  vaccinationValidUntil: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};
const contact = {
  id: 'c1',
  flatId: FLAT,
  contactName: 'Neighbor',
  relation: 'Friend',
  phone: '9800000099',
  createdAt: new Date(),
  updatedAt: new Date(),
};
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
      phone: PHONE,
      isPrimaryContact: true,
      isEmergencyContact: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
  pets: [pet],
  emergencyContacts: [contact],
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
        petCount: 1,
        activeTenantCount: 0,
      },
    ]),
    createMember: vi.fn().mockResolvedValue(detail.members[0]),
    findMember: vi.fn().mockResolvedValue(detail.members[0]),
    deleteMember: vi.fn().mockResolvedValue(undefined),
    createPet: vi.fn().mockResolvedValue(pet),
    findPet: vi.fn().mockResolvedValue(pet),
    deletePet: vi.fn().mockResolvedValue(undefined),
    createContact: vi.fn().mockResolvedValue(contact),
    findContact: vi.fn().mockResolvedValue(contact),
    deleteContact: vi.fn().mockResolvedValue(undefined),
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
  it('reads the resident own flat and blocks cross-flat access', async () => {
    const { service } = setup();
    expect((await service.myFlat(user(Role.RESIDENT))).members[0]?.phone).toBe(
      PHONE,
    );
    await expect(service.getFlat(user(Role.RESIDENT), OTHER)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.listFlats(user(Role.TREASURER), {}),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.getFlat(user(Role.GUARD, null), FLAT)).rejects.toThrow(
      ForbiddenException,
    );
  });
});

describe('DirectoryMutateService', () => {
  it('CRUDs members, pets, and contacts with DIRECTORY_UPDATED (no phones in audit)', async () => {
    const { mutate, audit } = setup();
    const resident = user(Role.RESIDENT);
    await mutate.addMember(resident, FLAT, {
      fullName: 'Asha',
      relation: FlatMemberRelation.OWNER,
      phone: PHONE,
    });
    await mutate.removeMember(resident, FLAT, 'm1');
    await mutate.addPet(resident, FLAT, { name: 'Bruno', species: PetSpecies.DOG });
    await mutate.removePet(resident, FLAT, 'p1');
    await mutate.addContact(resident, FLAT, {
      contactName: 'Neighbor',
      relation: 'Friend',
      phone: '9800000099',
    });
    await mutate.removeContact(resident, FLAT, 'c1');
    const payload = JSON.stringify(audit.record.mock.calls);
    expect(audit.record).toHaveBeenCalledTimes(6);
    expect(payload).toContain('DIRECTORY_UPDATED');
    expect(payload).not.toContain(PHONE);
    expect(payload).not.toContain('9800000099');
  });

  it('returns 404 for another flatId and forbids guards', async () => {
    const { mutate } = setup();
    const resident = user(Role.RESIDENT);
    await expect(
      mutate.removeMember(resident, OTHER, 'm1'),
    ).rejects.toThrow(NotFoundException);
    await expect(
      mutate.addPet(resident, OTHER, { name: 'X', species: PetSpecies.CAT }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      mutate.addMember(user(Role.GUARD, null), FLAT, {
        fullName: 'Asha',
        relation: FlatMemberRelation.OWNER,
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('FlatDirectoryRoleMapper', () => {
  it('fails closed for GUARD and TREASURER', () => {
    const mapper = new FlatDirectoryRoleMapper();
    expect(() => mapper.mapForRole(Role.GUARD, detail)).toThrow(
      ForbiddenException,
    );
    expect(() => mapper.mapForRole(Role.TREASURER, detail)).toThrow(
      ForbiddenException,
    );
  });
});