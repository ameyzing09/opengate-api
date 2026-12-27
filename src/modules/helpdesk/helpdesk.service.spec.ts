import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  HelpdeskCategory,
  HelpdeskPriority,
  HelpdeskStatus,
} from '../../common/enums/helpdesk.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { InMemoryObjectStorage } from '../../infrastructure/storage/in-memory-object-storage.js';
import {
  MAX_IMAGE_BYTES,
  validateImageUpload,
} from '../../infrastructure/storage/image-upload.validator.js';
import { HelpdeskLifecycleService } from './helpdesk-lifecycle.service.js';
import { HelpdeskPhotoService } from './helpdesk-photo.service.js';
import type { HelpdeskRepository } from './helpdesk.repository.js';
import { HelpdeskService } from './helpdesk.service.js';
import type { HelpdeskTicketDomain } from './helpdesk.types.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const FLAT = '11111111-1111-4111-8111-111111111111';

function user(role: Role, flatId: string | null = FLAT): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

const ticket: HelpdeskTicketDomain = {
  id: 't1',
  ticketNumber: 'HD-2026-0001',
  flatId: FLAT,
  wing: 'B',
  flatNumber: '304',
  raisedByUserId: 'u1',
  category: HelpdeskCategory.PLUMBING,
  priority: HelpdeskPriority.MEDIUM,
  status: HelpdeskStatus.OPEN,
  title: 'Leak',
  description: 'Kitchen tap drips',
  issuePhotoKey: 'helpdesk-photos/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
  assignedToName: null,
  assignedByUserId: null,
  resolutionNote: null,
  resolutionPhotoKey: null,
  resolvedAt: null,
  rating: null,
  ratingComment: null,
  ratedAt: null,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-01T00:00:00Z'),
};

function setup(status: HelpdeskStatus = HelpdeskStatus.OPEN) {
  const base = { ...ticket, status };
  const repo = {
    nextTicketNumber: vi.fn().mockResolvedValue('HD-2026-0001'),
    create: vi.fn().mockResolvedValue(base),
    findById: vi.fn().mockResolvedValue(base),
    list: vi.fn().mockResolvedValue([base]),
    updateIfStatus: vi.fn().mockImplementation(
      (_id: string, from: HelpdeskStatus, patch: { status?: HelpdeskStatus }) =>
        Promise.resolve({ ...base, ...patch, status: patch.status ?? from }),
    ),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const storage = new InMemoryObjectStorage();
  const photoService = new HelpdeskPhotoService(
    repo as unknown as HelpdeskRepository,
    storage,
  );
  const service = new HelpdeskService(
    repo as unknown as HelpdeskRepository,
    photoService,
    audit,
  );
  const lifecycle = new HelpdeskLifecycleService(
    repo as unknown as HelpdeskRepository,
    photoService,
    audit,
  );
  return { repo, audit, service, lifecycle, photoService, storage };
}

describe('HelpdeskPhotoService', () => {
  it('upload accepts JPEG magic bytes and stores under helpdesk-photos/', async () => {
    const { photoService, storage } = setup();
    const { photoToken } = await photoService.upload(JPEG);
    expect(photoToken).toMatch(/^helpdesk-photos\/.+\.jpg$/);
    expect(validateImageUpload(JPEG).contentType).toBe('image/jpeg');
    expect(await storage.getObject('helpdesk-photos', photoToken)).not.toBeNull();
  });

  it('rejects non-image payloads and oversized buffers', async () => {
    const { photoService } = setup();
    await expect(photoService.upload(Buffer.from('<html></html>'))).rejects.toThrow(
      BadRequestException,
    );
    const big = Buffer.concat([JPEG, Buffer.alloc(MAX_IMAGE_BYTES)]);
    await expect(photoService.upload(big)).rejects.toThrow(PayloadTooLargeException);
  });
});

describe('HelpdeskService', () => {
  it('resident create audits HELPDESK_CREATED', async () => {
    const { service, audit } = setup();
    await service.create(user(Role.RESIDENT), {
      category: HelpdeskCategory.PLUMBING,
      priority: HelpdeskPriority.MEDIUM,
      title: 'Leak',
      description: 'Kitchen tap drips',
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'HELPDESK_CREATED', actorId: 'u1' }),
    );
  });

  it('resident list scopes strictly to user.flatId', async () => {
    const { service, repo } = setup();
    const otherFlat = '22222222-2222-4222-8222-222222222222';
    await service.list(user(Role.RESIDENT, otherFlat), {});
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ flatId: otherFlat }),
    );
    expect(repo.list.mock.calls[0]?.[0]).not.toMatchObject({ flatId: FLAT });
  });
});

describe('HelpdeskLifecycleService', () => {
  it('resolve without resolutionNote is rejected', async () => {
    const { lifecycle } = setup(HelpdeskStatus.IN_PROGRESS);
    await expect(
      lifecycle.updateStatus(user(Role.SECRETARY, null), 't1', {
        status: HelpdeskStatus.RESOLVED,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('resolve audits HELPDESK_STATUS_UPDATED', async () => {
    const { lifecycle, audit } = setup(HelpdeskStatus.IN_PROGRESS);
    await lifecycle.updateStatus(user(Role.SECRETARY, null), 't1', {
      status: HelpdeskStatus.RESOLVED,
      resolutionNote: 'Fixed the tap washer',
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'HELPDESK_STATUS_UPDATED' }),
    );
  });

  it('rate audits HELPDESK_RATED', async () => {
    const { lifecycle, audit } = setup(HelpdeskStatus.RESOLVED);
    await lifecycle.rate(user(Role.RESIDENT), 't1', { rating: 5 });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'HELPDESK_RATED' }),
    );
  });
});