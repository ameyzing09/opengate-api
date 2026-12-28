import type {
  ExpensePaymentMode,
  MaintenanceBillStatus,
  SocietyExpenseCategory,
} from '../../common/enums/ledger.enum.js';

export type MaintenanceBillDomain = {
  id: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  billingPeriod: string;
  amountPaise: number;
  paidPaise: number;
  dueDate: Date;
  status: MaintenanceBillStatus;
  paymentRef: string | null;
  paidAt: Date | null;
  notes: string | null;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type MaintenanceBillDto = {
  id: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  billingPeriod: string;
  amountPaise: number;
  paidPaise: number;
  dueDate: string;
  status: MaintenanceBillStatus;
  paymentRef: string | null;
  paidAt: string | null;
  notes: string | null;
  createdAt: string;
};

export type SocietyExpenseDomain = {
  id: string;
  title: string;
  category: SocietyExpenseCategory;
  vendorName: string;
  amountPaise: number;
  expenseDate: Date;
  paymentMode: ExpensePaymentMode;
  referenceNumber: string | null;
  receiptFileName: string | null;
  receiptMimeType: string | null;
  receiptStorageKey: string | null;
  loggedByUserId: string;
  createdAt: Date;
};

export type SocietyExpenseDto = {
  id: string;
  title: string;
  category: SocietyExpenseCategory;
  vendorName: string;
  amountPaise: number;
  expenseDate: string;
  paymentMode: ExpensePaymentMode;
  referenceNumber: string | null;
  hasReceipt: boolean;
  createdAt: string;
};

export type NocDomain = {
  id: string;
  nocNumber: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  purpose: string;
  issuedByUserId: string;
  issuedAt: Date;
};

export type NocDto = {
  id: string;
  nocNumber: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  purpose: string;
  issuedAt: string;
};

export type DefaulterDto = {
  flatId: string;
  wing: string;
  flatNumber: string;
  unpaidBillsCount: number;
  totalDuePaise: number;
  oldestDueDate: string;
};

export type MyFlatLedgerDto = {
  totalBilledPaise: number;
  totalPaidPaise: number;
  outstandingPaise: number;
  bills: MaintenanceBillDto[];
  nocs: NocDto[];
};

export type LedgerSummaryDto = {
  totalCollectedPaise: number;
  totalExpensesPaise: number;
  netBalancePaise: number;
};

export type GenerateBillsResult = {
  createdCount: number;
  skippedCount: number;
};

export type BillListFilter = {
  billingPeriod?: string;
  status?: MaintenanceBillStatus;
  flatId?: string;
};

export type ExpenseListFilter = {
  category?: SocietyExpenseCategory;
  month?: string;
};
