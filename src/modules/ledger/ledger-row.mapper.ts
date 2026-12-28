import type {
  Flat,
  MaintenanceBill,
  NocCertificate,
  SocietyExpense,
} from '@prisma/client';
import {
  ExpensePaymentMode,
  MaintenanceBillStatus,
  SocietyExpenseCategory,
} from '../../common/enums/ledger.enum.js';
import type {
  MaintenanceBillDomain,
  NocDomain,
  SocietyExpenseDomain,
} from './ledger.types.js';

export function toBill(
  row: MaintenanceBill & { flat: Flat },
): MaintenanceBillDomain {
  return {
    id: row.id,
    flatId: row.flatId,
    wing: row.flat.wing,
    flatNumber: row.flat.flatNumber,
    billingPeriod: row.billingPeriod,
    amountPaise: row.amountPaise,
    paidPaise: row.paidPaise,
    dueDate: row.dueDate,
    status: row.status as MaintenanceBillStatus,
    paymentRef: row.paymentRef,
    paidAt: row.paidAt,
    notes: row.notes,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toExpense(row: SocietyExpense): SocietyExpenseDomain {
  return {
    id: row.id,
    title: row.title,
    category: row.category as SocietyExpenseCategory,
    vendorName: row.vendorName,
    amountPaise: row.amountPaise,
    expenseDate: row.expenseDate,
    paymentMode: row.paymentMode as ExpensePaymentMode,
    referenceNumber: row.referenceNumber,
    receiptFileName: row.receiptFileName,
    receiptMimeType: row.receiptMimeType,
    receiptStorageKey: row.receiptStorageKey,
    loggedByUserId: row.loggedByUserId,
    createdAt: row.createdAt,
  };
}

export function toNoc(row: NocCertificate & { flat: Flat }): NocDomain {
  return {
    id: row.id,
    nocNumber: row.nocNumber,
    flatId: row.flatId,
    wing: row.flat.wing,
    flatNumber: row.flat.flatNumber,
    purpose: row.purpose,
    issuedByUserId: row.issuedByUserId,
    issuedAt: row.issuedAt,
  };
}
