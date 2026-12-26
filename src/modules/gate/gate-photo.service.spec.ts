import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { InMemoryObjectStorage } from '../../infrastructure/storage/in-memory-object-storage.js';
import { GatePhotoService } from './gate-photo.service.js';
import type { GateRepository } from './gate.repository.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);

function user(role: Role, flatId: string | null): AuthenticatedUser {
  return { id: 'u', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

async function setup() {
  const storage = new InMemoryObjectStorage();
  const service0 = new GatePhotoService({} as GateRepository, storage);
  const { photoObjectKey } = await service0.upload(JPEG);
  const findEntryById = vi
    .fn()
    .mockResolvedValue({ flatId: 'flat-1', photoObjectKey });
  const service = new GatePhotoService(
    { findEntryById } as unknown as GateRepository,
    storage,
  );
  return { service, findEntryById, photoObjectKey };
}

describe('GatePhotoService', () => {
  it('stores validated uploads under a server-generated key', async () => {
    const { photoObjectKey } = await setup();
    expect(photoObjectKey).toMatch(/^gate-photos\/\d{4}\/\d{2}\/.+\.jpg$/);
  });

  it('serves the photo to the resident of the entry flat', async () => {
    const { service } = await setup();
    const photo = await service.fetch(user(Role.RESIDENT, 'flat-1'), 'e1');
    expect(photo.contentType).toBe('image/jpeg');
  });

  it('hides other flats entries from residents (404)', async () => {
    const { service } = await setup();
    await expect(
      service.fetch(user(Role.RESIDENT, 'flat-2'), 'e1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('403 for a resident without a flat; guards are not flat scoped', async () => {
    const { service } = await setup();
    await expect(
      service.fetch(user(Role.RESIDENT, null), 'e1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.fetch(user(Role.GUARD, null), 'e1'),
    ).resolves.toBeDefined();
  });

  it('404 when the entry has no photo', async () => {
    const { service, findEntryById } = await setup();
    findEntryById.mockResolvedValue({ flatId: 'flat-1', photoObjectKey: null });
    await expect(
      service.fetch(user(Role.GUARD, null), 'e1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
