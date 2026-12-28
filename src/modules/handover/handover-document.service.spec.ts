import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  GovernanceDocCategory,
  GovernanceDocVisibility,
} from '../../common/enums/governance.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { InMemoryObjectStorage } from '../../infrastructure/storage/in-memory-object-storage.js';
import type { HandoverDocumentRepository } from './handover-document.repository.js';
import { HandoverDocumentService } from './handover-document.service.js';
import { HandoverStorageService } from './handover-storage.service.js';
import type { GovernanceDocDomain } from './handover.types.js';

const resident = (): AuthenticatedUser => ({
  id: 'u-res',
  role: Role.RESIDENT,
  flatId: 'f1',
  displayName: 'U',
  preferredLocale: 'en',
});

const publicDoc: GovernanceDocDomain = {
  id: 'd1',
  title: 'Bylaws',
  category: GovernanceDocCategory.BYLAWS,
  visibility: GovernanceDocVisibility.PUBLIC,
  fileName: 'bylaws.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 8,
  storageKey: 'governance-docs/a.pdf',
  notes: null,
  documentDate: null,
  uploadedByUserId: 'u1',
  isArchived: false,
  createdAt: new Date('2026-12-01T00:00:00Z'),
};

function docService(found: GovernanceDocDomain | null = publicDoc) {
  const documents = {
    create: vi.fn(),
    findById: vi.fn().mockResolvedValue(found),
    list: vi.fn().mockResolvedValue([]),
    archive: vi.fn(),
  };
  return {
    documents,
    service: new HandoverDocumentService(
      documents as unknown as HandoverDocumentRepository,
      new HandoverStorageService(new InMemoryObjectStorage()),
      { record: vi.fn() },
    ),
  };
}

describe('HandoverDocumentService', () => {
  it('resident list and streams respect PUBLIC-only visibility', async () => {
    const { service, documents } = docService();
    await service.list(resident(), {});
    expect(documents.list).toHaveBeenCalledWith({
      category: undefined,
      visibility: undefined,
      publicOnly: true,
    });
    const secret = {
      ...publicDoc,
      id: 'd2',
      visibility: GovernanceDocVisibility.COMMITTEE_ONLY,
    };
    await expect(
      docService(secret).service.stream(resident(), 'd2'),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      docService({ ...publicDoc, id: 'd3', isArchived: true }).service.stream(
        resident(),
        'd3',
      ),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      docService(null).service.stream(resident(), 'x'),
    ).rejects.toThrow(NotFoundException);
  });
});
