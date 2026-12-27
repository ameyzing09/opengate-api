import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  CommitteeOfficeRole,
  GovernanceDocCategory,
  GovernanceDocVisibility,
} from '../../common/enums/governance.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { InMemoryObjectStorage } from '../../infrastructure/storage/in-memory-object-storage.js';
import { HandoverDocumentService } from './handover-document.service.js';
import type { HandoverDocumentRepository } from './handover-document.repository.js';
import { HandoverStorageService } from './handover-storage.service.js';
import { HandoverTransferRepository } from './handover-transfer.repository.js';
import { HandoverTransferService } from './handover-transfer.service.js';
import type { GovernanceDocDomain } from './handover.types.js';

const resident = (): AuthenticatedUser => ({
  id: 'u-res',
  role: Role.RESIDENT,
  flatId: 'f1',
  displayName: 'U',
  preferredLocale: 'en',
});
const chairman: AuthenticatedUser = {
  id: 'u-chair',
  role: Role.CHAIRMAN,
  flatId: null,
  displayName: 'C',
  preferredLocale: 'en',
};

const publicDoc: GovernanceDocDomain = {
  id: 'd1',
  title: 'Bylaws',
  category: GovernanceDocCategory.BYLAWS,
  visibility: GovernanceDocVisibility.PUBLIC,
  fileName: 'bylaws.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 8,
  storageKey: 'governance-docs/a.pdf',
  notes: null, documentDate: null,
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

function transferRepo(users: Record<string, { id: string; role: string }>) {
  const roleUpdates: Array<{ id: string; role: string }> = [];
  const revoked: string[] = [];
  const tx = {
    user: {
      findUnique: ({ where }: { where: { id: string } }) =>
        users[where.id] ?? null,
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: { role: string };
      }) => {
        roleUpdates.push({ id: where.id, role: data.role });
        users[where.id].role = data.role;
        return users[where.id];
      },
    },
    refreshToken: {
      updateMany: ({ where }: { where: { userId: string } }) => {
        revoked.push(where.userId);
        return { count: 1 };
      },
    },
    committeeHandover: {
      create: ({ data }: { data: Record<string, string> }) => ({
        id: 'h1',
        effectiveAt: new Date('2026-12-01T00:00:00Z'),
        ...data,
      }),
    },
  };
  return {
    repo: new HandoverTransferRepository({
      $transaction: (fn: (inner: typeof tx) => Promise<unknown>) => fn(tx),
    } as unknown as PrismaService),
    roleUpdates,
    revoked,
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
    await expect(docService(secret).service.stream(resident(), 'd2')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      docService({ ...publicDoc, id: 'd3', isArchived: true }).service.stream(
        resident(),
        'd3',
      ),
    ).rejects.toThrow(ForbiddenException);
    await expect(docService(null).service.stream(resident(), 'x')).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('HandoverTransferService', () => {
  it('chairman transfer audits COMMITTEE_HANDOVER and rejects self-transfer', async () => {
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new HandoverTransferService(
      {
        list: vi.fn(),
        transfer: vi.fn().mockResolvedValue({
          id: 'h1',
          roleTransferred: CommitteeOfficeRole.SECRETARY,
          fromUserId: 'from',
          toUserId: 'to',
          initiatedByUserId: 'u-chair',
          handoverNote: 'AGM',
          effectiveAt: new Date('2026-12-01T00:00:00Z'),
        }),
      } as unknown as HandoverTransferRepository,
      audit,
    );
    const dto = {
      roleTransferred: CommitteeOfficeRole.SECRETARY,
      fromUserId: 'from',
      toUserId: 'to',
      handoverNote: 'AGM',
    };
    await service.transfer(chairman, dto);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'COMMITTEE_HANDOVER' }),
    );
    await expect(
      service.transfer(chairman, { ...dto, fromUserId: 'same', toUserId: 'same' }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('HandoverTransferRepository', () => {
  it('updates roles, revokes tokens, and blocks GUARD successors', async () => {
    const ok = transferRepo({
      from: { id: 'from', role: Role.SECRETARY },
      to: { id: 'to', role: Role.RESIDENT },
    });
    await ok.repo.transfer({
      roleTransferred: CommitteeOfficeRole.SECRETARY,
      fromUserId: 'from',
      toUserId: 'to',
      initiatedByUserId: 'u-chair',
      handoverNote: 'note',
    });
    expect(ok.roleUpdates).toEqual([
      { id: 'to', role: CommitteeOfficeRole.SECRETARY },
      { id: 'from', role: Role.RESIDENT },
    ]);
    expect(ok.revoked).toEqual(['from']);
    const bad = transferRepo({
      from: { id: 'from', role: Role.TREASURER },
      to: { id: 'to', role: Role.GUARD },
    });
    await expect(
      bad.repo.transfer({
        roleTransferred: CommitteeOfficeRole.TREASURER,
        fromUserId: 'from',
        toUserId: 'to',
        initiatedByUserId: 'u-chair',
        handoverNote: 'nope',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});