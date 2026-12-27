import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Role } from '../../common/enums/role.enum.js';
import { InMemoryObjectStorage } from '../../infrastructure/storage/in-memory-object-storage.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { HelpdeskPhotoService } from './helpdesk-photo.service.js';
import type { HelpdeskRepository } from './helpdesk.repository.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const FLAT = '11111111-1111-4111-8111-111111111111';

function user(role: Role, flatId: string | null = FLAT): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

describe('HelpdeskPhotoService', () => {
  it('uploads a JPEG and returns a helpdesk-photos token', async () => {
    const storage = new InMemoryObjectStorage();
    const service = new HelpdeskPhotoService(
      {} as HelpdeskRepository,
      storage,
    );
    const { photoToken } = await service.upload(JPEG);
    expect(photoToken).toMatch(/^helpdesk-photos\/[0-9a-f-]{36}\.jpg$/);
    expect(await storage.getObject('helpdesk-photos', photoToken)).not.toBeNull();
  });

  it('rejects traversal keys on attach', async () => {
    const service = new HelpdeskPhotoService(
      {} as HelpdeskRepository,
      new InMemoryObjectStorage(),
    );
    await expect(
      service.assertStoredKey('../kyc-vault/x.jpg'),
    ).rejects.toThrow(BadRequestException);
  });

  it('hides another flat ticket photo from residents', async () => {
    const repo = {
      findById: vi.fn().mockResolvedValue({
        flatId: 'other-flat',
        issuePhotoKey: 'helpdesk-photos/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
        resolutionPhotoKey: null,
      }),
    };
    const service = new HelpdeskPhotoService(
      repo as unknown as HelpdeskRepository,
      new InMemoryObjectStorage(),
    );
    await expect(
      service.fetch(user(Role.RESIDENT), 't1', 'issue'),
    ).rejects.toThrow(NotFoundException);
  });
});
