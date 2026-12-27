import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { KycVerificationStatus } from '../../common/enums/kyc.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import type { KycDocumentRepository } from './kyc-document.repository.js';
import type { KycLeaseRepository } from './kyc-lease.repository.js';
import { KycLeaseService } from './kyc-lease.service.js';
import type { TenantLeaseDomain } from './kyc.types.js';

const FLAT = '11111111-1111-4111-8111-111111111111';

function user(role: Role, flatId: string | null = FLAT): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

const lease: TenantLeaseDomain = {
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

function setup() {
  const leases = {
    create: vi.fn().mockResolvedValue(lease),
    list: vi.fn().mockResolvedValue([lease]),
    findById: vi.fn().mockResolvedValue(lease),
    review: vi.fn().mockResolvedValue({
      ...lease,
      verificationStatus: KycVerificationStatus.VERIFIED,
    }),
    listExpiring: vi.fn().mockResolvedValue([lease]),
  };
  const documents = { flatExists: vi.fn().mockResolvedValue(true) };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new KycLeaseService(
    leases as unknown as KycLeaseRepository,
    documents as unknown as KycDocumentRepository,
    audit,
  );
  return { service, leases, audit };
}

describe('KycLeaseService', () => {
  it('creates a PENDING lease for a resident and audits', async () => {
    const { service, leases, audit } = setup();
    const dto = await service.create(user(Role.RESIDENT), {
      tenantFullName: 'Tenant',
      tenantPhone: '9800000099',
      leaseStartDate: '2026-01-01',
      leaseEndDate: '2026-12-31',
    });
    expect(leases.create).toHaveBeenCalledWith(
      expect.objectContaining({
        flatId: FLAT,
        verificationStatus: KycVerificationStatus.PENDING,
      }),
    );
    expect(dto.tenantFullName).toBe('Tenant');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'TENANT_LEASE_CREATED' }),
    );
  });

  it('lets the secretary create a VERIFIED lease by default', async () => {
    const { service, leases } = setup();
    await service.create(user(Role.SECRETARY, null), {
      flatId: FLAT,
      tenantFullName: 'Tenant',
      tenantPhone: '9800000099',
      leaseStartDate: '2026-01-01',
      leaseEndDate: '2026-12-31',
    });
    expect(leases.create).toHaveBeenCalledWith(
      expect.objectContaining({
        verificationStatus: KycVerificationStatus.VERIFIED,
      }),
    );
  });

  it('scopes resident lease lists to their own flat', async () => {
    const { service, leases } = setup();
    await service.list(user(Role.RESIDENT), {});
    expect(leases.list).toHaveBeenCalledWith({
      flatId: FLAT,
      status: undefined,
    });
  });

  it('requires rejectionReason when rejecting a lease', async () => {
    const { service } = setup();
    await expect(
      service.review(user(Role.SECRETARY, null), 'l1', {
        verificationStatus: KycVerificationStatus.REJECTED,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('forbids residents from lease expiry alerts', async () => {
    const { service } = setup();
    await expect(
      service.expiring(user(Role.RESIDENT), {}),
    ).rejects.toThrow(ForbiddenException);
  });

  it('forbids guards from creating leases', async () => {
    const { service } = setup();
    await expect(
      service.create(user(Role.GUARD, null), {
        tenantFullName: 'Tenant',
        tenantPhone: '9800000099',
        leaseStartDate: '2026-01-01',
        leaseEndDate: '2026-12-31',
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
