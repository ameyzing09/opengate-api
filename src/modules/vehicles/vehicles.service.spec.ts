import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { Role } from '../../common/enums/role.enum.js';
import { VehicleType } from '../../common/enums/vehicle-type.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { VehicleRoleMapper } from './mappers/vehicle-role.mapper.js';
import { formatDisplayPlate, normalizePlate } from './plate.util.js';
import type { VehiclesRepository } from './vehicles.repository.js';
import { VehiclesService } from './vehicles.service.js';
import type { VehicleDomain } from './vehicles.types.js';

const FLAT_A = '11111111-1111-4111-8111-111111111111';
const FLAT_B = '22222222-2222-4222-8222-222222222222';

function user(role: Role, flatId: string | null = null): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

const vehicle: VehicleDomain = {
  id: 'v1',
  flatId: FLAT_A,
  wing: 'B',
  flatNumber: '304',
  plateNumber: 'MH12AB1234',
  displayPlate: 'MH 12 AB 1234',
  vehicleType: VehicleType.FOUR_WHEELER,
  makeModel: 'Swift',
  stickerNumber: 'STK-1',
  isActive: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
};

function setup() {
  const repo = {
    create: vi.fn().mockResolvedValue(vehicle),
    findById: vi.fn().mockResolvedValue(vehicle),
    update: vi.fn().mockResolvedValue(vehicle),
    remove: vi.fn().mockResolvedValue(undefined),
    searchByPlate: vi.fn().mockResolvedValue([vehicle]),
    listByFlat: vi.fn().mockResolvedValue([vehicle]),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new VehiclesService(repo as unknown as VehiclesRepository, audit);
  return { repo, audit, service };
}

const base = { plateNumber: 'mh-12 ab 1234', vehicleType: VehicleType.FOUR_WHEELER };

describe('plate utils', () => {
  it('normalizes and formats', () => {
    expect(normalizePlate('mh-12 ab 1234')).toBe('MH12AB1234');
    expect(formatDisplayPlate('MH12AB1234')).toBe('MH 12 AB 1234');
    expect(formatDisplayPlate('KA01X')).toBe('KA01X');
  });
});

describe('VehicleRoleMapper privacy wall', () => {
  it('guards get exactly the allowlisted fields', () => {
    const dto = new VehicleRoleMapper().mapForRole(Role.GUARD, vehicle);
    expect(Object.keys(dto).sort()).toEqual(
      ['displayPlate', 'flatNumber', 'id', 'makeModel', 'stickerNumber', 'vehicleType', 'wing'].sort(),
    );
  });
});

describe('VehiclesService', () => {
  it('residents register for their own flat with a normalized plate', async () => {
    const { service, repo } = setup();
    await service.create(user(Role.RESIDENT, FLAT_A), base);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        flatId: FLAT_A,
        plateNumber: 'MH12AB1234',
        displayPlate: 'MH 12 AB 1234',
      }),
    );
  });

  it('403 when a resident targets another flat or sets a sticker', async () => {
    const { service, repo } = setup();
    const resident = user(Role.RESIDENT, FLAT_A);
    await expect(
      service.create(resident, { ...base, flatId: FLAT_B }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.create(resident, { ...base, stickerNumber: 'S1' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('committee needs a flatId and may assign stickers', async () => {
    const { service, repo } = setup();
    await expect(service.create(user(Role.SECRETARY), base)).rejects.toThrow();
    await service.create(user(Role.SECRETARY), {
      ...base,
      flatId: FLAT_B,
      stickerNumber: 'S9',
    });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ flatId: FLAT_B, stickerNumber: 'S9' }),
    );
  });

  it('residents cannot update/delete other flats vehicles (404) or edit stickers (403)', async () => {
    const { service, repo } = setup();
    const other = user(Role.RESIDENT, FLAT_B);
    await expect(service.update(other, 'v1', {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.remove(other, 'v1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.update(user(Role.RESIDENT, FLAT_A), 'v1', { stickerNumber: 'X' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.update).not.toHaveBeenCalled();
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('owner can update and delete; plate edits re-normalize', async () => {
    const { service, repo } = setup();
    const owner = user(Role.RESIDENT, FLAT_A);
    await service.update(owner, 'v1', { plateNumber: 'mh 14 zz 9999' });
    expect(repo.update).toHaveBeenCalledWith(
      'v1',
      expect.objectContaining({
        plateNumber: 'MH14ZZ9999',
        displayPlate: 'MH 14 ZZ 9999',
      }),
    );
    await service.remove(owner, 'v1');
    expect(repo.remove).toHaveBeenCalledWith('v1');
  });

  it('search normalizes the query and never leaks owner data to guards', async () => {
    const { service, repo } = setup();
    const result = await service.search(user(Role.GUARD), ' ab-12 ');
    expect(repo.searchByPlate).toHaveBeenCalledWith('AB12');
    expect(JSON.stringify(result)).not.toMatch(/phone|email|owner|kyc/i);
    await expect(service.search(user(Role.GUARD), '-')).rejects.toThrow();
  });

  it('partial plate search matches normalized plates and returns wing + flat', async () => {
    const { service, repo } = setup();
    const hits = await service.search(user(Role.GUARD), '1234');
    expect(repo.searchByPlate).toHaveBeenCalledWith('1234');
    expect(hits[0]).toMatchObject({ wing: 'B', flatNumber: '304' });
  });

  it('duplicate plate surfaces 409 PLATE_EXISTS', async () => {
    const { service, repo } = setup();
    repo.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['plate_number'] },
      }),
    );
    await expect(service.create(user(Role.RESIDENT, FLAT_A), base)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('my-flat requires a flat', async () => {
    const { service, repo } = setup();
    await expect(service.listMyFlat(user(Role.RESIDENT))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await service.listMyFlat(user(Role.RESIDENT, FLAT_A));
    expect(repo.listByFlat).toHaveBeenCalledWith(FLAT_A);
  });
});
