import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { MaintenanceBillStatus } from '../../common/enums/ledger.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { LedgerBillsService } from './ledger-bills.service.js';
import type { LedgerBillsRepository } from './ledger-bills.repository.js';
import { LedgerDefaultersService } from './ledger-defaulters.service.js';
import { LedgerNocService } from './ledger-noc.service.js';
import type { LedgerNocRepository } from './ledger-noc.repository.js';
import type { MaintenanceBillDomain } from './ledger.types.js';

function user(role: Role, flatId: string | null = 'f1'): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

const dueFuture = new Date('2027-01-10T00:00:00.000Z');

function bill(over: Partial<MaintenanceBillDomain> = {}): MaintenanceBillDomain {
  return {
    id: 'b1',
    flatId: 'f1',
    wing: 'A',
    flatNumber: '101',
    billingPeriod: '2026-11',
    amountPaise: 1000,
    paidPaise: 0,
    dueDate: dueFuture,
    status: MaintenanceBillStatus.PENDING,
    paymentRef: null,
    paidAt: null,
    notes: null,
    createdByUserId: 'u1',
    createdAt: new Date('2026-11-01T00:00:00Z'),
    updatedAt: new Date('2026-11-01T00:00:00Z'),
    ...over,
  };
}

describe('LedgerBillsService', () => {
  it('generate skips flats already billed for the period', async () => {
    const bills = {
      existingFlatIds: vi.fn().mockResolvedValue(['f1', 'f2']),
      billedFlatIds: vi.fn().mockResolvedValue(new Set(['f1'])),
      createMany: vi.fn().mockResolvedValue(1),
      listFlatIds: vi.fn(),
    };
    const service = new LedgerBillsService(
      bills as unknown as LedgerBillsRepository,
      { record: vi.fn() },
    );
    const result = await service.generate(user(Role.TREASURER), {
      billingPeriod: '2026-12',
      amountPaise: 500,
      dueDate: '2026-12-10',
      flatIds: ['f1', 'f2'],
    });
    expect(result).toEqual({ createdCount: 1, skippedCount: 1 });
    expect(bills.createMany).toHaveBeenCalledWith([
      expect.objectContaining({ flatId: 'f2', billingPeriod: '2026-12' }),
    ]);
  });

  it('records partial then full payment and rejects overpay', async () => {
    let paidPaise = 0;
    const amountPaise = 1000;
    const billsRepo = {
      recordPayment: vi.fn(
        (
          _id: string,
          payment: number,
          _ref: string | null,
          _paidAt: Date,
          statusFor: (
            paid: number,
            amount: number,
            due: Date,
          ) => MaintenanceBillStatus,
        ) => {
          const next = paidPaise + payment;
          if (next > amountPaise) {
            return Promise.resolve('overpay' as const);
          }
          paidPaise = next;
          return Promise.resolve({
            ...bill({ paidPaise }),
            status: statusFor(next, amountPaise, dueFuture),
          });
        },
      ),
    };
    const service = new LedgerBillsService(
      billsRepo as unknown as LedgerBillsRepository,
      { record: vi.fn() },
    );
    const partial = await service.recordPayment(user(Role.TREASURER), 'b1', {
      paymentAmountPaise: 400,
    });
    expect(partial.status).toBe(MaintenanceBillStatus.PARTIAL);
    const paid = await service.recordPayment(user(Role.TREASURER), 'b1', {
      paymentAmountPaise: 600,
    });
    expect(paid.status).toBe(MaintenanceBillStatus.PAID);
    await expect(
      service.recordPayment(user(Role.TREASURER), 'b1', {
        paymentAmountPaise: 1,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('LedgerNocService', () => {
  it('issues when outstanding is zero; blocks pending dues', async () => {
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const nocs = {
      flatExists: vi.fn().mockResolvedValue(true),
      nextNumber: vi.fn().mockResolvedValue('NOC-2026-0001'),
      create: vi.fn().mockResolvedValue({
        id: 'n1',
        nocNumber: 'NOC-2026-0001',
        flatId: 'f1',
        purpose: 'Sale',
        issuedByUserId: 'u1',
        issuedAt: new Date('2026-12-01T00:00:00Z'),
      }),
      list: vi.fn(),
      listByFlat: vi.fn(),
    };
    const bills = {
      outstandingForFlat: vi
        .fn()
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(500),
      list: vi.fn(),
    };
    const service = new LedgerNocService(
      nocs as unknown as LedgerNocRepository,
      bills as unknown as LedgerBillsRepository,
      audit,
    );
    await service.issue(user(Role.TREASURER), 'f1', { purpose: 'Sale' });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'NOC_ISSUED' }),
    );
    await expect(
      service.issue(user(Role.TREASURER), 'f1', { purpose: 'Rent' }),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof ConflictException &&
        (error.getResponse() as { code: string }).code === 'PENDING_DUES_EXIST',
    );
  });
});

describe('LedgerDefaultersService', () => {
  it('audits DEFAULTER_LIST_VIEWED and returns unpaid flats only', async () => {
    const bills = {
      unpaidBills: vi
        .fn()
        .mockResolvedValue([bill({ flatId: 'f1', paidPaise: 0 })]),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new LedgerDefaultersService(
      bills as unknown as LedgerBillsRepository,
      audit,
    );
    const rows = await service.list(user(Role.TREASURER));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.flatId).toBe('f1');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DEFAULTER_LIST_VIEWED' }),
    );
    await expect(service.list(user(Role.RESIDENT))).rejects.toThrow(
      ForbiddenException,
    );
  });
});