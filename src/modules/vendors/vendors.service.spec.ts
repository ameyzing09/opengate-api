import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Role } from '../../common/enums/role.enum.js';
import { VendorServiceCategory } from '../../common/enums/vendor.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { VendorContractsService } from './vendor-contracts.service.js';
import type { VendorContractsRepository } from './vendor-contracts.repository.js';
import { VendorsService } from './vendors.service.js';
import type { VendorsRepository } from './vendors.repository.js';
import type { VendorAmcContractDomain, VendorDomain } from './vendors.types.js';

function user(role: Role): AuthenticatedUser {
  return {
    id: 'u1',
    role,
    flatId: null,
    displayName: 'U',
    preferredLocale: 'en',
  };
}

const vendor: VendorDomain = {
  id: 'v1',
  name: 'Apex Elevators',
  serviceCategory: VendorServiceCategory.LIFT,
  contactPerson: 'Ravi',
  phone: '9800000001',
  email: null,
  gstNumber: null,
  isActive: true,
  activeContractCount: 1,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

describe('VendorsService', () => {
  it('lists vendors for treasurer and rejects residents', async () => {
    const vendors = {
      list: vi.fn().mockResolvedValue([vendor]),
      create: vi.fn(),
      findById: vi.fn(),
      update: vi.fn(),
    };
    const service = new VendorsService(
      vendors as unknown as VendorsRepository,
      { record: vi.fn() },
    );
    const rows = await service.list(user(Role.TREASURER), {});
    expect(rows[0]?.activeContractCount).toBe(1);
    await expect(service.list(user(Role.RESIDENT), {})).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.create(user(Role.TREASURER), {
        name: 'X',
        serviceCategory: VendorServiceCategory.LIFT,
        contactPerson: 'Y',
        phone: '1',
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('VendorContractsService', () => {
  it('classifies expired AMC contracts', async () => {
    const contract: VendorAmcContractDomain = {
      id: 'c1',
      vendorId: 'v1',
      vendorName: 'Apex Elevators',
      contractTitle: 'Lift AMC',
      startDate: new Date('2025-01-01T00:00:00.000Z'),
      endDate: new Date('2020-01-01T00:00:00.000Z'),
      annualCostPaise: 100,
      serviceFrequency: 'MONTHLY',
      notes: null,
      isActive: true,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    };
    const contracts = {
      listExpiring: vi.fn().mockResolvedValue([contract]),
    };
    const vendors = { requireVendor: vi.fn() };
    const service = new VendorContractsService(
      contracts as unknown as VendorContractsRepository,
      vendors as unknown as VendorsService,
      { record: vi.fn() },
    );
    const alerts = await service.expiring(user(Role.CHAIRMAN), {
      withinDays: 30,
    });
    expect(alerts[0]?.alertSeverity).toBe('EXPIRED');
    await expect(
      service.expiring(user(Role.GUARD), { withinDays: 30 }),
    ).rejects.toThrow(ForbiddenException);
  });
});
