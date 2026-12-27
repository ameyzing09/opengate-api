import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { monthRange } from '../../common/time/ist-date.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toExpense } from './ledger-row.mapper.js';
import type {
  ExpenseListFilter,
  SocietyExpenseDomain,
} from './ledger.types.js';
import type {
  ExpensePaymentMode,
  SocietyExpenseCategory,
} from '../../common/enums/ledger.enum.js';

export type CreateExpenseInput = {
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
};

@Injectable()
export class LedgerExpensesRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: CreateExpenseInput): Promise<SocietyExpenseDomain> {
    try {
      return toExpense(await this.prisma.societyExpense.create({ data: input }));
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(id: string): Promise<SocietyExpenseDomain | null> {
    const row = await this.prisma.societyExpense.findUnique({ where: { id } });
    return row ? toExpense(row) : null;
  }

  async list(filter: ExpenseListFilter): Promise<SocietyExpenseDomain[]> {
    const where: Prisma.SocietyExpenseWhereInput = {};
    if (filter.category) {
      where.category = filter.category;
    }
    if (filter.month) {
      const range = monthRange(filter.month);
      where.expenseDate = { gte: range.start, lt: range.end };
    }
    const rows = await this.prisma.societyExpense.findMany({
      where,
      orderBy: { expenseDate: 'desc' },
      take: 500,
    });
    return rows.map(toExpense);
  }

  async attachReceipt(
    id: string,
    receipt: {
      receiptFileName: string;
      receiptMimeType: string;
      receiptStorageKey: string;
    },
  ): Promise<SocietyExpenseDomain> {
    return toExpense(
      await this.prisma.societyExpense.update({
        where: { id },
        data: receipt,
      }),
    );
  }

  async sumAmountPaise(month?: string): Promise<number> {
    const where: Prisma.SocietyExpenseWhereInput = {};
    if (month) {
      const range = monthRange(month);
      where.expenseDate = { gte: range.start, lt: range.end };
    }
    const result = await this.prisma.societyExpense.aggregate({
      where,
      _sum: { amountPaise: true },
    });
    return result._sum.amountPaise ?? 0;
  }
}
