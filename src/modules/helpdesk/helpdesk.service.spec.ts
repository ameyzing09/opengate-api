import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  HelpdeskCategory,
  HelpdeskPriority,
  HelpdeskStatus,
} from '../../common/enums/helpdesk.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { HelpdeskLifecycleService } from './helpdesk-lifecycle.service.js';
import type { HelpdeskPhotoService } from './helpdesk-photo.service.js';
import type { HelpdeskRepository } from './helpdesk.repository.js';
import { HelpdeskService } from './helpdesk.service.js';
import { HelpdeskRoleMapper } from './mappers/helpdesk-role.mapper.js';
import type { HelpdeskTicketDomain } from './helpdesk.types.js';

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

function setup() {
  const repo = {
    nextTicketNumber: vi.fn().mockResolvedValue('HD-2026-0001'),
    create: vi.fn().mockResolvedValue(ticket),
    findById: vi.fn().mockResolvedValue(ticket),
    list: vi.fn().mockResolvedValue([ticket]),
    updateIfStatus: vi.fn().mockResolvedValue({
      ...ticket,
      status: HelpdeskStatus.IN_PROGRESS,
      assignedToName: 'Ravi',
    }),
  };
  const photos = {
    assertStoredKey: vi.fn().mockResolvedValue(ticket.issuePhotoKey),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new HelpdeskService(
    repo as unknown as HelpdeskRepository,
    photos as unknown as HelpdeskPhotoService,
    audit,
  );
  const lifecycle = new HelpdeskLifecycleService(
    repo as unknown as HelpdeskRepository,
    photos as unknown as HelpdeskPhotoService,
    audit,
  );
  return { repo, photos, audit, service, lifecycle };
}

describe('HelpdeskRoleMapper', () => {
  it('never leaks storage keys', () => {
    const dto = new HelpdeskRoleMapper().mapForRole(Role.RESIDENT, ticket);
    expect(dto.hasIssuePhoto).toBe(true);
    expect(JSON.stringify(dto)).not.toMatch(/helpdesk-photos|issuePhotoKey/);
  });

  it('forbids GUARD projections', () => {
    expect(() =>
      new HelpdeskRoleMapper().mapForRole(Role.GUARD, ticket),
    ).toThrow(ForbiddenException);
  });
});

describe('HelpdeskService', () => {
  it('resident creates an OPEN ticket for their flat', async () => {
    const { service, repo, audit } = setup();
    const dto = await service.create(user(Role.RESIDENT), {
      category: HelpdeskCategory.PLUMBING,
      priority: HelpdeskPriority.MEDIUM,
      title: 'Leak',
      description: 'Kitchen tap drips',
    });
    expect(repo.create).toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'HELPDESK_CREATED' }),
    );
    expect(dto.status).toBe(HelpdeskStatus.OPEN);
    expect(dto).not.toHaveProperty('issuePhotoKey');
  });

  it('lists only the resident flat tickets', async () => {
    const { service, repo } = setup();
    await service.list(user(Role.RESIDENT), {});
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ flatId: FLAT }),
    );
  });

  it('committee lists all tickets with filters', async () => {
    const { service, repo } = setup();
    await service.list(user(Role.SECRETARY, null), {
      status: HelpdeskStatus.OPEN,
    });
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ status: HelpdeskStatus.OPEN }),
    );
    expect(repo.list.mock.calls[0]?.[0]).not.toHaveProperty('flatId');
  });

  it('rejects GUARD and TREASURER on list', async () => {
    const { service } = setup();
    await expect(service.list(user(Role.GUARD, null), {})).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.list(user(Role.TREASURER), {})).rejects.toThrow(
      ForbiddenException,
    );
  });
});

describe('HelpdeskLifecycleService', () => {
  it('secretary assigns and moves OPEN to IN_PROGRESS', async () => {
    const { lifecycle, audit } = setup();
    const dto = await lifecycle.assign(user(Role.SECRETARY, null), 't1', {
      assignedToName: 'Ravi',
    });
    expect(dto.status).toBe(HelpdeskStatus.IN_PROGRESS);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'HELPDESK_ASSIGNED' }),
    );
  });

  it('resident cancels own OPEN ticket', async () => {
    const { lifecycle, repo } = setup();
    repo.updateIfStatus.mockResolvedValue({
      ...ticket,
      status: HelpdeskStatus.CANCELLED,
    });
    const dto = await lifecycle.cancel(user(Role.RESIDENT), 't1');
    expect(dto.status).toBe(HelpdeskStatus.CANCELLED);
  });
});
