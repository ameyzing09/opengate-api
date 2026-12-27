import { isoDate } from '../../common/time/ist-date.js';
import type { DefaulterDto } from './ledger.types.js';

type UnpaidBill = {
  flatId: string;
  wing: string;
  flatNumber: string;
  amountPaise: number;
  paidPaise: number;
  dueDate: Date;
};

type Acc = Omit<DefaulterDto, 'oldestDueDate'> & { oldestDueDate: Date };

export function toDefaulters(bills: UnpaidBill[]): DefaulterDto[] {
  const byFlat = new Map<string, Acc>();
  for (const bill of bills) {
    mergeBill(byFlat, bill);
  }
  return [...byFlat.values()].map((row) => ({
    ...row,
    oldestDueDate: isoDate(row.oldestDueDate),
  }));
}

function mergeBill(byFlat: Map<string, Acc>, bill: UnpaidBill): void {
  const due = bill.amountPaise - bill.paidPaise;
  const current = byFlat.get(bill.flatId);
  if (!current) {
    byFlat.set(bill.flatId, {
      flatId: bill.flatId,
      wing: bill.wing,
      flatNumber: bill.flatNumber,
      unpaidBillsCount: 1,
      totalDuePaise: due,
      oldestDueDate: bill.dueDate,
    });
    return;
  }
  current.unpaidBillsCount += 1;
  current.totalDuePaise += due;
  if (bill.dueDate.getTime() < current.oldestDueDate.getTime()) {
    current.oldestDueDate = bill.dueDate;
  }
}
