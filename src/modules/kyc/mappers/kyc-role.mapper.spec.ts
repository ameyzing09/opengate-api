import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  KycDocType,
  KycVerificationStatus,
} from '../../../common/enums/kyc.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import { KycRoleMapper } from './kyc-role.mapper.js';
import type { KycDocumentDomain, TenantLeaseDomain } from '../kyc.types.js';

const lease: TenantLeaseDomain = {
  id: 'l1',
  flatId: 'f1',
  wing: 'A',
  flatNumber: '101',
  tenantFullName: 'Tenant',
  tenantPhone: '9800000099',
  tenantEmail: 't@example.local',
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

const doc: KycDocumentDomain = {
  id: 'd1',
  flatId: 'f1',
  tenantLeaseId: 'l1',
  docType: KycDocType.RENT_AGREEMENT,
  fileName: 'lease.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 12,
  storageKey: 'kyc-vault/f1/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf',
  verificationStatus: KycVerificationStatus.PENDING,
  reviewNote: null,
  uploadedByUserId: 'u1',
  reviewedByUserId: null,
  reviewedAt: null,
  createdAt: new Date('2026-12-01T00:00:00Z'),
};

describe('KycRoleMapper privacy wall', () => {
  it('never emits storageKey on document projections', () => {
    const mapper = new KycRoleMapper();
    const dto = mapper.mapDocument(Role.SECRETARY, doc);
    expect(dto.fileName).toBe('lease.pdf');
    expect(dto).not.toHaveProperty('storageKey');
    expect(JSON.stringify(dto)).not.toContain('kyc-vault');
  });

  it('fails closed for GUARD and TREASURER', () => {
    const mapper = new KycRoleMapper();
    expect(() => mapper.mapForRole(Role.GUARD, lease)).toThrow(
      ForbiddenException,
    );
    expect(() => mapper.mapDocument(Role.TREASURER, doc)).toThrow(
      ForbiddenException,
    );
  });
});
