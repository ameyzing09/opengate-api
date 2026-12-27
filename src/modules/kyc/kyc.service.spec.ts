import {
  BadRequestException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  KycDocType,
  KycVerificationStatus,
  LeaseAlertSeverity,
} from '../../common/enums/kyc.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { InMemoryObjectStorage } from '../../infrastructure/storage/in-memory-object-storage.js';
import { MAX_KYC_BYTES } from '../../infrastructure/storage/kyc-upload.validator.js';
import type { KycDocumentRepository } from './kyc-document.repository.js';
import { KycDocumentService } from './kyc-document.service.js';
import type { KycLeaseRepository } from './kyc-lease.repository.js';
import { KycLeaseService } from './kyc-lease.service.js';
import * as leaseAlert from './kyc-lease-alert.js';
import { KycStorageService } from './kyc-storage.service.js';
import type { KycDocumentDomain, TenantLeaseDomain } from './kyc.types.js';

const FLAT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const PDF = Buffer.from('%PDF-1.1 stub');
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const FIXED_TODAY = new Date('2026-06-15T00:00:00.000Z');
const SECRETARY = { id: 'u1', role: Role.SECRETARY, flatId: null, displayName: 'S', preferredLocale: 'en' } satisfies AuthenticatedUser;

function resident(flatId: string | null = FLAT): AuthenticatedUser {
  return { id: 'u1', role: Role.RESIDENT, flatId, displayName: 'U', preferredLocale: 'en' };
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

const leaseBase: TenantLeaseDomain = {
  id: 'l1',
  flatId: FLAT,
  wing: 'A',
  flatNumber: '101',
  tenantFullName: 'Tenant',
  tenantPhone: '9800000099',
  tenantEmail: null,
  leaseStartDate: new Date('2026-01-01T00:00:00.000Z'),
  leaseEndDate: new Date('2026-12-31T00:00:00.000Z'),
  verificationStatus: KycVerificationStatus.PENDING,
  rejectionReason: null,
  verifiedByUserId: null,
  verifiedAt: null,
  isActive: true,
  createdByUserId: 'u1',
  createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-01T00:00:00Z'),
};

function leaseEnding(isoDate: string): TenantLeaseDomain {
  return { ...leaseBase, leaseEndDate: new Date(`${isoDate}T00:00:00.000Z`) };
}

function docSetup(found: KycDocumentDomain | null = doc) {
  const documents = {
    create: vi.fn().mockResolvedValue(doc),
    findById: vi.fn().mockResolvedValue(found),
    list: vi.fn().mockResolvedValue(found ? [found] : []),
    review: vi.fn().mockResolvedValue(doc),
    flatExists: vi.fn().mockResolvedValue(true),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const storage = new InMemoryObjectStorage();
  const service = new KycDocumentService(
    documents as unknown as KycDocumentRepository,
    { findById: vi.fn() } as unknown as KycLeaseRepository,
    new KycStorageService(storage),
    audit,
  );
  return { service, audit, storage };
}

function leaseSetup(rows: TenantLeaseDomain[] = [leaseBase]) {
  const leases = {
    create: vi.fn().mockResolvedValue(leaseBase),
    list: vi.fn().mockResolvedValue(rows),
    findById: vi.fn().mockResolvedValue(leaseBase),
    review: vi.fn().mockResolvedValue(leaseBase),
    listExpiring: vi.fn().mockResolvedValue(rows),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new KycLeaseService(
    leases as unknown as KycLeaseRepository,
    { flatExists: vi.fn().mockResolvedValue(true) } as unknown as KycDocumentRepository,
    audit,
  );
  return { service, leases, audit };
}

describe('KycStorageService', () => {
  it('validates magic bytes and size with InMemoryObjectStorage', async () => {
    const kycStorage = new KycStorageService(new InMemoryObjectStorage());
    expect((await kycStorage.upload(FLAT, PDF, 'id.pdf')).mimeType).toBe(
      'application/pdf',
    );
    expect((await kycStorage.upload(FLAT, JPEG, 'photo.jpg')).mimeType).toBe(
      'image/jpeg',
    );
    await expect(
      kycStorage.upload(FLAT, Buffer.from('<html></html>'), 'evil.pdf'),
    ).rejects.toThrow(BadRequestException);
    const huge = Buffer.alloc(MAX_KYC_BYTES + 1, 0xff);
    huge[0] = 0xff;
    huge[1] = 0xd8;
    huge[2] = 0xff;
    await expect(kycStorage.upload(FLAT, huge, 'big.jpg')).rejects.toThrow(
      PayloadTooLargeException,
    );
  });
});

describe('KycDocumentService', () => {
  it('requires reviewNote when rejecting a document', async () => {
    const { service } = docSetup();
    await expect(
      service.review(SECRETARY, 'd1', {
        verificationStatus: KycVerificationStatus.REJECTED,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('audits empty document list with count 0 for committee flat scope', async () => {
    const { service, audit } = docSetup(null);
    await service.list(SECRETARY, { flatId: OTHER });
    expect(audit.record).toHaveBeenCalledWith({
      actorId: SECRETARY.id,
      action: 'KYC_DOCUMENT_VIEWED',
      resource: 'kyc/documents',
      metadata: {
        actorUserId: SECRETARY.id,
        actorRole: Role.SECRETARY,
        flatId: OTHER,
        accessMode: 'METADATA',
        count: 0,
      },
    });
    const payload = JSON.stringify(audit.record.mock.calls);
    expect(payload).not.toContain('storageKey');
    expect(payload).not.toContain('9800000099');
  });

  it('audits list and stream with KYC_DOCUMENT_VIEWED and no vault keys', async () => {
    const { service, audit, storage } = docSetup();
    await service.list(SECRETARY, {});
    await storage.putObject('kyc-vault', doc.storageKey, PDF, 'application/pdf');
    await service.stream(resident(), 'd1');
    const payload = JSON.stringify(audit.record.mock.calls);
    expect(payload.match(/KYC_DOCUMENT_VIEWED/g)?.length).toBe(3);
    expect(payload).not.toContain('storageKey');
    expect(payload).not.toContain(doc.storageKey);
    expect(payload).not.toContain('9800000099');
    const scoped = docSetup({ ...doc, flatId: OTHER });
    await expect(scoped.service.stream(resident(), 'd1')).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('KycLeaseService', () => {
  it('requires rejectionReason when rejecting a lease', async () => {
    const { service } = leaseSetup();
    await expect(
      service.review(SECRETARY, 'l1', {
        verificationStatus: KycVerificationStatus.REJECTED,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('classifies EXPIRED vs EXPIRING_SOON and excludes leases past withinDays', async () => {
    const spy = vi.spyOn(leaseAlert, 'istDateOnly').mockReturnValue(FIXED_TODAY);
    const expired = leaseAlert.toLeaseAlert(leaseEnding('2026-06-01'), FIXED_TODAY);
    expect(expired.alertSeverity).toBe(LeaseAlertSeverity.EXPIRED);
    expect(expired.daysRemaining).toBeLessThan(0);
    const soon = leaseAlert.toLeaseAlert(leaseEnding('2026-07-01'), FIXED_TODAY);
    expect(soon.alertSeverity).toBe(LeaseAlertSeverity.EXPIRING_SOON);

    const inWindow = leaseEnding('2026-07-10');
    const outWindow = leaseEnding('2026-08-20');
    const { service, leases } = leaseSetup([]);
    leases.listExpiring.mockImplementation((until: Date) =>
      Promise.resolve(
        [inWindow, outWindow].filter(
          (row) => row.leaseEndDate.getTime() <= until.getTime(),
        ),
      ),
    );
    const alerts = await service.expiring(SECRETARY, { withinDays: 30 });
    expect(leases.listExpiring).toHaveBeenCalledWith(
      leaseAlert.addUtcDays(FIXED_TODAY, 30),
    );
    expect(alerts.map((row) => row.id)).toEqual([inWindow.id]);
    spy.mockRestore();
  });
});