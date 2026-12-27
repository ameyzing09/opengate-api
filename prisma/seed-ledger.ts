import type { PrismaClient } from '@prisma/client';
import {
  ExpensePaymentMode,
  MaintenanceBillStatus,
  SocietyExpenseCategory,
} from '@prisma/client';

const BILL_A101_ID = '5eed0014-0000-4000-8000-000000000001';
const BILL_B304_ID = '5eed0014-0000-4000-8000-000000000002';
const EXPENSE_1_ID = '5eed0015-0000-4000-8000-000000000001';
const EXPENSE_2_ID = '5eed0015-0000-4000-8000-000000000002';
const DAY_MS = 24 * 60 * 60 * 1000;

export async function seedLedger(
  prisma: PrismaClient,
  a101: string,
  b304: string,
  treasurerId: string,
): Promise<void> {
  await seedBills(prisma, a101, b304, treasurerId);
  await seedExpenses(prisma, treasurerId);
}

async function seedBills(
  prisma: PrismaClient,
  a101: string,
  b304: string,
  treasurerId: string,
): Promise<void> {
  const duePast = new Date(Date.now() - 20 * DAY_MS);
  const duePaid = new Date(Date.now() - 40 * DAY_MS);
  await prisma.maintenanceBill.upsert({
    where: { id: BILL_A101_ID },
    create: {
      id: BILL_A101_ID,
      flatId: a101,
      billingPeriod: '2026-11',
      amountPaise: 450000,
      paidPaise: 0,
      dueDate: duePast,
      status: MaintenanceBillStatus.OVERDUE,
      createdByUserId: treasurerId,
    },
    update: { status: MaintenanceBillStatus.OVERDUE, paidPaise: 0 },
  });
  await prisma.maintenanceBill.upsert({
    where: { id: BILL_B304_ID },
    create: {
      id: BILL_B304_ID,
      flatId: b304,
      billingPeriod: '2026-11',
      amountPaise: 450000,
      paidPaise: 450000,
      dueDate: duePaid,
      status: MaintenanceBillStatus.PAID,
      paymentRef: 'SEED-B304',
      paidAt: duePaid,
      createdByUserId: treasurerId,
    },
    update: { status: MaintenanceBillStatus.PAID, paidPaise: 450000 },
  });
}

async function seedExpenses(
  prisma: PrismaClient,
  treasurerId: string,
): Promise<void> {
  await prisma.societyExpense.upsert({
    where: { id: EXPENSE_1_ID },
    create: {
      id: EXPENSE_1_ID,
      title: 'Lift AMC quarterly',
      category: SocietyExpenseCategory.VENDOR_AMC,
      vendorName: 'Apex Elevators',
      amountPaise: 4500000,
      expenseDate: new Date('2026-12-01T00:00:00.000Z'),
      paymentMode: ExpensePaymentMode.BANK_TRANSFER,
      referenceNumber: 'UTR-SEED-1',
      loggedByUserId: treasurerId,
    },
    update: {},
  });
  await prisma.societyExpense.upsert({
    where: { id: EXPENSE_2_ID },
    create: {
      id: EXPENSE_2_ID,
      title: 'Common area electricity',
      category: SocietyExpenseCategory.UTILITIES,
      vendorName: 'MSEDCL',
      amountPaise: 820000,
      expenseDate: new Date('2026-12-05T00:00:00.000Z'),
      paymentMode: ExpensePaymentMode.UPI,
      loggedByUserId: treasurerId,
    },
    update: {},
  });
}
