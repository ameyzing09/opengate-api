import { MaintenanceBillStatus } from '../../common/enums/ledger.enum.js';
import type { MaintenanceBillDomain } from './ledger.types.js';

export function deriveBillStatus(
  amountPaise: number,
  paidPaise: number,
  dueDate: Date,
  today: Date,
): MaintenanceBillStatus {
  if (paidPaise >= amountPaise) {
    return MaintenanceBillStatus.PAID;
  }
  if (dueDate.getTime() < today.getTime()) {
    return MaintenanceBillStatus.OVERDUE;
  }
  if (paidPaise > 0) {
    return MaintenanceBillStatus.PARTIAL;
  }
  return MaintenanceBillStatus.PENDING;
}

export function withDerivedStatus(
  bill: MaintenanceBillDomain,
  today: Date,
): MaintenanceBillDomain {
  return {
    ...bill,
    status: deriveBillStatus(
      bill.amountPaise,
      bill.paidPaise,
      bill.dueDate,
      today,
    ),
  };
}

export function outstandingPaise(bill: {
  amountPaise: number;
  paidPaise: number;
}): number {
  return Math.max(0, bill.amountPaise - bill.paidPaise);
}
