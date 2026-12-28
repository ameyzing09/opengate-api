import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Role } from '../../common/enums/role.enum.js';
import { VendorServiceCategory } from '../../common/enums/vendor.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import {
  addUtcDays,
  istDateOnly,
} from '../../common/time/ist-date.js';
import { toAmcAlert } from './amc-alert.js';
import { VendorContractsService } from './vendor-contracts.service.js';
import type { VendorContractsRepository } from './vendor-contracts.repository.js';
import { CreateAmcContractDto } from './dto/vendors.dto.js';
import { VendorsService } from './vendors.service.js';
import type { VendorsRepository } from './vendors.repository.js';
import type { VendorAmcContractDomain, VendorDomain } from './vendors.types.js';

const FIXED = new Date('2026-06-15T10:00:00.000Z');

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

function contract(endDate: string): VendorAmcContractDomain {
  return {
    id: 'c1',
    vendorId: 'v1',
    vendorName: 'Apex Elevators',
    contractTitle: 'Lift AMC',
    startDate: new Date('2025-01-01T00:00:00.000Z'),
    endDate: new Date(`${endDate}T00:00:00.000Z`),
    annualCostPaise: 100,
    serviceFrequency: 'MONTHLY',
    notes: null,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };
}

function contractsService(rows: VendorAmcContractDomain[]) {
  const repo = { listExpiring: vi.fn().mockResolvedValue(rows) };
  const service = new VendorContractsService(
    repo as unknown as VendorContractsRepository,
    { requireVendor: vi.fn() } as unknown as VendorsService,
    { record: vi.fn() },
  );
  return { service, repo };
}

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
    expect((await service.list(user(Role.TREASURER), {}))[0]?.name).toBe(
      'Apex Elevators',
    );
    await expect(service.list(user(Role.RESIDENT), {})).rejects.toThrow(
      ForbiddenException,
    );
  });
});

describe('VendorContractsService AMC alerts', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('classifies EXPIRED and EXPIRING_SOON at a fixed clock', () => {
    vi.setSystemTime(FIXED);
    const today = istDateOnly();
    const expired = toAmcAlert(contract('2026-01-01'), today);
    expect(expired.alertSeverity).toBe('EXPIRED');
    expect(expired.daysRemaining).toBeLessThan(0);
    const soon = toAmcAlert(contract('2026-06-20'), today);
    expect(soon.alertSeverity).toBe('EXPIRING_SOON');
    expect(soon.daysRemaining).toBeGreaterThanOrEqual(0);
    expect(soon.daysRemaining).toBeLessThanOrEqual(30);
  });

  it('expiring queries repository with withinDays window only', async () => {
    vi.setSystemTime(FIXED);
    const today = istDateOnly();
    const withinDays = 30;
    const { service, repo } = contractsService([contract('2026-06-20')]);
    const alerts = await service.expiring(user(Role.CHAIRMAN), { withinDays });
    expect(repo.listExpiring).toHaveBeenCalledWith(addUtcDays(today, withinDays));
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.alertSeverity).toBe('EXPIRING_SOON');
    const futureOnly = contractsService([]);
    await futureOnly.service.expiring(user(Role.CHAIRMAN), { withinDays });
    expect(futureOnly.repo.listExpiring).toHaveBeenCalledWith(
      addUtcDays(today, withinDays),
    );
  });

  it('rejects invalid contract window and negative annualCostPaise', async () => {
    const repo = {
      createContract: vi.fn(),
      listExpiring: vi.fn(),
    };
    const service = new VendorContractsService(
      repo as unknown as VendorContractsRepository,
      {
        requireVendor: vi.fn().mockResolvedValue(vendor),
      } as unknown as VendorsService,
      { record: vi.fn() },
    );
    await expect(
      service.createContract(user(Role.CHAIRMAN), 'v1', {
        contractTitle: 'X',
        startDate: '2026-12-31',
        endDate: '2026-01-01',
        annualCostPaise: 100,
        serviceFrequency: 'MONTHLY',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(repo.createContract).not.toHaveBeenCalled();

    const dto = plainToInstance(CreateAmcContractDto, {
      contractTitle: 'X',
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      annualCostPaise: -1,
      serviceFrequency: 'MONTHLY',
    });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'annualCostPaise')).toBe(true);
  });
});