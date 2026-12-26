import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { Role } from '../../common/enums/role.enum.js';
import type { IAuditLogger } from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import type { CreateGuestPassDto } from './dto/create-guest-pass.dto.js';
import type { GatePassRepository } from './gate-pass.repository.js';
import { GatePassService } from './gate-pass.service.js';
import { GuestPassStatus, type GuestPassDomain } from './gate-pass.types.js';

const HOUR = 60 * 60 * 1000;
const FLAT = '11111111-1111-4111-8111-111111111111';
const OTHER_FLAT = '22222222-2222-4222-8222-222222222222';

function user(role: Role, flatId: string | null = FLAT): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

function body(startInH = 1, hours = 4): CreateGuestPassDto {
  const from = Date.now() + startInH * HOUR;
  return {
    guestName: 'Aarav',
    validFrom: new Date(from).toISOString(),
    validUntil: new Date(from + hours * HOUR).toISOString(),
  };
}

function passRow(overrides: Partial<GuestPassDomain> = {}): GuestPassDomain {
  return {
    id: 'p1',
    flatId: FLAT,
    createdByUserId: 'u1',
    guestName: 'Aarav',
    otpCode: '123456',
    validFrom: new Date(Date.now() - HOUR),
    validUntil: new Date(Date.now() + HOUR),
    usedAt: null,
    revokedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

function setup(repo: Partial<GatePassRepository> = {}) {
  const record = vi.fn().mockResolvedValue(undefined);
  const audit: IAuditLogger = { record };
  const create =
    repo.create ??
    vi.fn((input: Parameters<GatePassRepository['create']>[0]) =>
      Promise.resolve(passRow({ ...input, id: 'new' })),
    );
  const repository = { ...repo, create } as unknown as GatePassRepository;
  return { service: new GatePassService(repository, audit), record, create };
}

describe('GatePassService.create', () => {
  it('creates a 6-digit pass bound to the caller flat with QR payload + audit', async () => {
    const { service, record } = setup();
    const dto = await service.create(user(Role.RESIDENT), body());
    expect(dto.otpCode).toMatch(/^\d{6}$/);
    expect(dto.qrPayload).toBe(`OPENGATE:PASS:${FLAT}:${dto.otpCode}`);
    expect(dto.status).toBe(GuestPassStatus.UPCOMING);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GUEST_PASS_CREATED', actorId: 'u1' }),
    );
    expect(JSON.stringify(record.mock.calls[0])).not.toContain(dto.otpCode!);
  });

  it('rejects windows longer than 72h, inverted or already expired', async () => {
    const { service } = setup();
    const resident = user(Role.RESIDENT);
    await expect(service.create(resident, body(1, 73))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.create(resident, body(1, 72))).resolves.toBeDefined();
    await expect(service.create(resident, body(1, -2))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.create(resident, body(-10, 2))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('forbids non-residents and residents without a flat', async () => {
    const { service } = setup();
    await expect(
      service.create(user(Role.GUARD, null), body()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.create(user(Role.CHAIRMAN), body()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.create(user(Role.RESIDENT, null), body()),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('retries on an OTP unique-index collision', async () => {
    const collision = new Prisma.PrismaClientKnownRequestError('dup', {
      code: 'P2002',
      clientVersion: 'test',
    });
    const create = vi
      .fn()
      .mockRejectedValueOnce(collision)
      .mockResolvedValueOnce(passRow());
    const { service } = setup({ create });
    await expect(
      service.create(user(Role.RESIDENT), body()),
    ).resolves.toBeDefined();
    expect(create).toHaveBeenCalledTimes(2);
  });
});

describe('GatePassService.list / revoke', () => {
  it('lists strictly for the caller flat', async () => {
    const listForFlat = vi.fn().mockResolvedValue([passRow()]);
    const { service } = setup({ listForFlat });
    const items = await service.list(user(Role.RESIDENT));
    expect(listForFlat).toHaveBeenCalledWith(FLAT, expect.any(Date));
    expect(items).toHaveLength(1);
    await expect(service.list(user(Role.GUARD, null))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('revokes an unused pass and audits it', async () => {
    const revoked = passRow({ revokedAt: new Date() });
    const { service, record } = setup({
      findByIdForFlat: vi.fn().mockResolvedValue(passRow()),
      revokeUnused: vi.fn().mockResolvedValue(revoked),
    });
    const dto = await service.revoke(user(Role.RESIDENT), 'p1');
    expect(dto.status).toBe(GuestPassStatus.REVOKED);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GUEST_PASS_REVOKED' }),
    );
  });

  it('returns 404 for a pass of another flat (scoped lookup)', async () => {
    const findByIdForFlat = vi.fn().mockResolvedValue(null);
    const { service } = setup({ findByIdForFlat });
    await expect(
      service.revoke(user(Role.RESIDENT, OTHER_FLAT), 'p1'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(findByIdForFlat).toHaveBeenCalledWith('p1', OTHER_FLAT);
  });

  it('returns 409 when the pass is already used or revoked', async () => {
    const { service } = setup({
      findByIdForFlat: vi
        .fn()
        .mockResolvedValue(passRow({ usedAt: new Date() })),
      revokeUnused: vi.fn().mockResolvedValue(null),
    });
    await expect(
      service.revoke(user(Role.RESIDENT), 'p1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
