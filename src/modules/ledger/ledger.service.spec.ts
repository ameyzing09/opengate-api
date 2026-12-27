import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  ExpensePaymentMode,
  MaintenanceBillStatus,
  SocietyExpenseCategory,
} from '../../common/enums/ledger.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { LedgerBillsService } from './ledger-bills.service.js';
import type { LedgerBillsRepository } from './ledger-bills.repository.js';
import { LedgerDefaultersService } from './ledger-defaulters.service.js';
import { LedgerExpensesService } from './ledger-expenses.service.js';
import type { LedgerExpensesRepository } from './ledger-expenses.repository.js';
import { LedgerNocService } from './ledger-noc.service.js';
import type { LedgerNocRepository } from './ledger-noc.repository.js';
import { LedgerStorageService } from './ledger-storage.service.js';
import { InMemoryObjectStorage } from '../../infrastructure/storage/in-memory-object-storage.js';
import type {
  MaintenanceBillDomain,
  SocietyExpenseDomain,
} from './ledger.types.js';

function user(role: Role, flatId: string | null = 'f1'): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

const bill: MaintenanceBillDomain = {
  id: 'b1',
  flatId: 'f1',
  wing: 'A',
  flatNumber: '101',
  billingPeriod: '2026-11',
  amountPaise: 500000,
  paidPaise: 0,
  dueDate: new Date('2026-11-10T00:00:00.000Z'),
  status: MaintenanceBillStatus.OVERDUE,
  paymentRef: null,
  paidAt: null,
  notes: null,
  createdByUserId: 'u1',
  createdAt: new Date('2026-11-01T00:00:00Z'),
  updatedAt: new Date('2026-11-01T00:00:00Z'),
};

const expense: SocietyExpenseDomain = {
  id: 'e1',
  title: 'Lift AMC',
  category: SocietyExpenseCategory.VENDOR_AMC,
  vendorName: 'Apex Elevators',
  amountPaise: 120000,
  expenseDate: new Date('2026-12-01T00:00:00.000Z'),
  paymentMode: ExpensePaymentMode.BANK_TRANSFER,
  referenceNumber: 'UTR1',
  receiptFileName: 'r.pdf',
  receiptMimeType: 'application/pdf',
  receiptStorageKey: 'ledger-receipts/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf',
  loggedByUserId: 'u1',
  createdAt: new Date('2026-12-01T00:00:00Z'),
};

describe('Ledger privacy and money', () => {
  it('exposes defaulters only to TREASURER and audits the view', async () => {
    const bills = { unpaidBills: vi.fn().mockResolvedValue([bill]) };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new LedgerDefaultersService(
      bills as unknown as LedgerBillsRepository,
      audit,
    );
    const rows = await service.list(user(Role.TREASURER));
    expect(rows[0]?.flatNumber).toBe('101');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DEFAULTER_LIST_VIEWED' }),
    );
    for (const role of [Role.RESIDENT, Role.GUARD, Role.SECRETARY, Role.CHAIRMAN]) {
      await expect(service.list(user(role))).rejects.toThrow(ForbiddenException);
    }
  });

  it('rejects overpayment and maps expenses without receipt keys', async () => {
    const billsRepo = {
      recordPayment: vi.fn().mockResolvedValue('overpay'),
    };
    const billService = new LedgerBillsService(
      billsRepo as unknown as LedgerBillsRepository,
      { record: vi.fn() },
    );
    await expect(
      billService.recordPayment(user(Role.TREASURER), 'b1', {
        paymentAmountPaise: 1,
      }),
    ).rejects.toThrow(BadRequestException);

    const expenses = {
      list: vi.fn().mockResolvedValue([expense]),
      create: vi.fn(),
      findById: vi.fn(),
      attachReceipt: vi.fn(),
      sumAmountPaise: vi.fn().mockResolvedValue(120000),
    };
    const expenseService = new LedgerExpensesService(
      expenses as unknown as LedgerExpensesRepository,
      { sumPaidPaise: vi.fn().mockResolvedValue(500000) } as unknown as LedgerBillsRepository,
      new LedgerStorageService(new InMemoryObjectStorage()),
      { record: vi.fn() },
    );
    const rows = await expenseService.list(user(Role.RESIDENT), {});
    expect(rows[0]?.hasReceipt).toBe(true);
    expect(JSON.stringify(rows)).not.toContain('receiptStorageKey');
    expect(JSON.stringify(rows)).not.toContain('ledger-receipts');
    const summary = await expenseService.summary(user(Role.RESIDENT), {});
    expect(summary).toEqual({
      totalCollectedPaise: 500000,
      totalExpensesPaise: 120000,
      netBalancePaise: 380000,
    });
    expect(JSON.stringify(summary)).not.toContain('A-101');
  });

  it('blocks NOC issue when dues remain and rejects non-treasurer bill reads', async () => {
    const nocs = {
      flatExists: vi.fn().mockResolvedValue(true),
      nextNumber: vi.fn(),
      create: vi.fn(),
      list: vi.fn(),
      listByFlat: vi.fn(),
    };
    const bills = {
      outstandingForFlat: vi.fn().mockResolvedValue(100),
      list: vi.fn(),
    };
    const nocService = new LedgerNocService(
      nocs as unknown as LedgerNocRepository,
      bills as unknown as LedgerBillsRepository,
      { record: vi.fn() },
    );
    await expect(
      nocService.issue(user(Role.TREASURER), 'f1', { purpose: 'Sale' }),
    ).rejects.toThrow(ConflictException);

    const billService = new LedgerBillsService(
      bills as unknown as LedgerBillsRepository,
      { record: vi.fn() },
    );
    await expect(
      billService.list(user(Role.SECRETARY), {}),
    ).rejects.toThrow(ForbiddenException);
  });
});
