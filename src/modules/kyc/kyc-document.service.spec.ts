import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  KycDocType,
  KycVerificationStatus,
} from '../../common/enums/kyc.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { InMemoryObjectStorage } from '../../infrastructure/storage/in-memory-object-storage.js';
import type { KycDocumentRepository } from './kyc-document.repository.js';
import { KycDocumentService } from './kyc-document.service.js';
import type { KycLeaseRepository } from './kyc-lease.repository.js';
import { KycStorageService } from './kyc-storage.service.js';
import type { KycDocumentDomain } from './kyc.types.js';

const FLAT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const PDF = Buffer.from('%PDF-1.1 stub');

function user(role: Role, flatId: string | null = FLAT): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

const doc: KycDocumentDomain = {
  id: 'd1',
  flatId: FLAT,
  tenantLeaseId: null,
  docType: KycDocType.TENANT_ID_PROOF,
  fileName: 'id.pdf',
  mimeType: 'application/pdf',
  sizeBytes: PDF.length,
  storageKey: `kyc-vault/${FLAT}/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf`,
  verificationStatus: KycVerificationStatus.PENDING,
  reviewNote: null,
  uploadedByUserId: 'u1',
  reviewedByUserId: null,
  reviewedAt: null,
  createdAt: new Date('2026-12-01T00:00:00Z'),
};

function setup(found: KycDocumentDomain | null = doc) {
  const documents = {
    create: vi.fn().mockResolvedValue(doc),
    findById: vi.fn().mockResolvedValue(found),
    list: vi.fn().mockResolvedValue(found ? [found] : []),
    review: vi.fn().mockResolvedValue({
      ...doc,
      verificationStatus: KycVerificationStatus.VERIFIED,
    }),
    flatExists: vi.fn().mockResolvedValue(true),
  };
  const leases = { findById: vi.fn() };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const storage = new InMemoryObjectStorage();
  const kycStorage = new KycStorageService(storage);
  const service = new KycDocumentService(
    documents as unknown as KycDocumentRepository,
    leases as unknown as KycLeaseRepository,
    kycStorage,
    audit,
  );
  return { service, documents, audit, storage, kycStorage };
}

describe('KycDocumentService', () => {
  it('uploads a PDF, stores it in kyc-vault, and omits storageKey', async () => {
    const { service, documents } = setup();
    const dto = await service.upload(user(Role.RESIDENT), {
      file: PDF,
      fileName: 'id.pdf',
      fields: { docType: KycDocType.TENANT_ID_PROOF },
    });
    expect(dto).not.toHaveProperty('storageKey');
    expect(documents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        flatId: FLAT,
        mimeType: 'application/pdf',
      }),
    );
  });

  it('audits METADATA views before returning the list', async () => {
    const { service, audit } = setup();
    await service.list(user(Role.SECRETARY, null), {});
    const entry = audit.record.mock.calls[0]?.[0] as {
      action: string;
      metadata: { accessMode: string };
    };
    expect(entry.action).toBe('KYC_DOCUMENT_VIEWED');
    expect(entry.metadata.accessMode).toBe('METADATA');
  });

  it('audits STREAM before fetching bytes and hides other flats', async () => {
    const { service, audit, storage } = setup();
    await storage.putObject('kyc-vault', doc.storageKey, PDF, 'application/pdf');
    const file = await service.stream(user(Role.RESIDENT), 'd1');
    expect(file.contentType).toBe('application/pdf');
    const entry = audit.record.mock.calls[0]?.[0] as {
      action: string;
      metadata: { accessMode: string };
    };
    expect(entry.action).toBe('KYC_DOCUMENT_VIEWED');
    expect(entry.metadata.accessMode).toBe('STREAM');

    const other = setup({ ...doc, flatId: OTHER });
    await expect(
      other.service.stream(user(Role.RESIDENT), 'd1'),
    ).rejects.toThrow(NotFoundException);
  });

  it('forbids guards from listing documents', async () => {
    const { service } = setup();
    await expect(service.list(user(Role.GUARD, null), {})).rejects.toThrow(
      ForbiddenException,
    );
  });
});
