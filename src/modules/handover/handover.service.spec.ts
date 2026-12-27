import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  CommitteeOfficeRole,
  GovernanceDocCategory,
  GovernanceDocVisibility,
} from '../../common/enums/governance.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { InMemoryObjectStorage } from '../../infrastructure/storage/in-memory-object-storage.js';
import { HandoverDocumentService } from './handover-document.service.js';
import type { HandoverDocumentRepository } from './handover-document.repository.js';
import { HandoverStorageService } from './handover-storage.service.js';
import { HandoverTransferService } from './handover-transfer.service.js';
import type { HandoverTransferRepository } from './handover-transfer.repository.js';
import type {
  CommitteeHandoverDomain,
  GovernanceDocDomain,
} from './handover.types.js';

const PDF = Buffer.from('%PDF-1.1 stub');

function user(role: Role): AuthenticatedUser {
  return {
    id: 'u1',
    role,
    flatId: role === Role.RESIDENT ? 'f1' : null,
    displayName: 'U',
    preferredLocale: 'en',
  };
}

const publicDoc: GovernanceDocDomain = {
  id: 'd1',
  title: 'Bylaws',
  category: GovernanceDocCategory.BYLAWS,
  visibility: GovernanceDocVisibility.PUBLIC,
  fileName: 'bylaws.pdf',
  mimeType: 'application/pdf',
  sizeBytes: PDF.length,
  storageKey: 'governance-docs/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf',
  notes: null,
  documentDate: null,
  uploadedByUserId: 'u1',
  isArchived: false,
  createdAt: new Date('2026-12-01T00:00:00Z'),
};

const secretDoc: GovernanceDocDomain = {
  ...publicDoc,
  id: 'd2',
  title: 'Blueprint',
  category: GovernanceDocCategory.BLUEPRINT,
  visibility: GovernanceDocVisibility.COMMITTEE_ONLY,
  storageKey: 'governance-docs/bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf',
};

function docSetup(found: GovernanceDocDomain | null = publicDoc) {
  const documents = {
    create: vi.fn().mockResolvedValue(publicDoc),
    findById: vi.fn().mockResolvedValue(found),
    list: vi.fn().mockResolvedValue(found ? [found] : []),
    archive: vi.fn().mockResolvedValue({ ...publicDoc, isArchived: true }),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const storage = new InMemoryObjectStorage();
  const service = new HandoverDocumentService(
    documents as unknown as HandoverDocumentRepository,
    new HandoverStorageService(storage),
    audit,
  );
  return { service, documents, audit, storage };
}

describe('HandoverDocumentService', () => {
  it('lists public docs for residents and never returns storageKey', async () => {
    const { service, documents } = docSetup();
    const rows = await service.list(user(Role.RESIDENT), {});
    expect(documents.list).toHaveBeenCalledWith({
      category: undefined,
      visibility: undefined,
      publicOnly: true,
    });
    expect(JSON.stringify(rows)).not.toContain('storageKey');
    expect(JSON.stringify(rows)).not.toContain('governance-docs');
  });

  it('rejects GUARD and treasurer BYLAWS uploads', async () => {
    const { service } = docSetup();
    await expect(service.list(user(Role.GUARD), {})).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.upload(user(Role.TREASURER), {
        file: PDF,
        fileName: 'x.pdf',
        fields: {
          title: 'Bylaws',
          category: GovernanceDocCategory.BYLAWS,
          visibility: GovernanceDocVisibility.PUBLIC,
        },
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks resident COMMITTEE_ONLY streams with zero file bytes', async () => {
    const { service, storage } = docSetup(secretDoc);
    await storage.putObject(
      'governance-docs',
      secretDoc.storageKey,
      PDF,
      'application/pdf',
    );
    await expect(
      service.stream(user(Role.RESIDENT), secretDoc.id),
    ).rejects.toThrow(ForbiddenException);
  });

  it('uploads a treasurer bank statement and audits', async () => {
    const { service, audit } = docSetup();
    const dto = await service.upload(user(Role.TREASURER), {
      file: PDF,
      fileName: 'stmt.pdf',
      fields: {
        title: 'March statement',
        category: GovernanceDocCategory.BANK_STATEMENT,
        visibility: GovernanceDocVisibility.COMMITTEE_ONLY,
      },
    });
    expect(dto).not.toHaveProperty('storageKey');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_DOC_UPLOADED' }),
    );
  });
});

describe('HandoverTransferService', () => {
  const record: CommitteeHandoverDomain = {
    id: 'h1',
    roleTransferred: CommitteeOfficeRole.SECRETARY,
    fromUserId: 'from',
    toUserId: 'to',
    initiatedByUserId: 'u1',
    handoverNote: 'AGM handover',
    effectiveAt: new Date('2026-12-01T00:00:00Z'),
  };

  it('lets the chairman transfer an office and audits COMMITTEE_HANDOVER', async () => {
    const transfers = {
      list: vi.fn(),
      transfer: vi.fn().mockResolvedValue(record),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new HandoverTransferService(
      transfers as unknown as HandoverTransferRepository,
      audit,
    );
    const dto = await service.transfer(user(Role.CHAIRMAN), {
      roleTransferred: CommitteeOfficeRole.SECRETARY,
      fromUserId: 'from',
      toUserId: 'to',
      handoverNote: 'AGM handover',
    });
    expect(dto.roleTransferred).toBe(CommitteeOfficeRole.SECRETARY);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'COMMITTEE_HANDOVER' }),
    );
  });

  it('rejects non-chairman transfer attempts', async () => {
    const service = new HandoverTransferService(
      { list: vi.fn(), transfer: vi.fn() } as unknown as HandoverTransferRepository,
      { record: vi.fn() },
    );
    await expect(
      service.transfer(user(Role.SECRETARY), {
        roleTransferred: CommitteeOfficeRole.TREASURER,
        fromUserId: 'from',
        toUserId: 'to',
        handoverNote: 'nope',
      }),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.list(user(Role.RESIDENT))).rejects.toThrow(
      ForbiddenException,
    );
  });
});
