import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { MaintenanceBillStatus } from '../../common/enums/ledger.enum.js';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toBill } from './ledger-row.mapper.js';
import type { BillListFilter, MaintenanceBillDomain } from './ledger.types.js';

const WITH_FLAT = { flat: true } as const;

@Injectable()
export class LedgerBillsRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async listFlatIds(): Promise<string[]> {
    const rows = await this.prisma.flat.findMany({ select: { id: true } });
    return rows.map((row) => row.id);
  }

  async existingFlatIds(ids: string[]): Promise<string[]> {
    const rows = await this.prisma.flat.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async billedFlatIds(
    billingPeriod: string,
    flatIds: string[],
  ): Promise<Set<string>> {
    const rows = await this.prisma.maintenanceBill.findMany({
      where: { billingPeriod, flatId: { in: flatIds } },
      select: { flatId: true },
    });
    return new Set(rows.map((row) => row.flatId));
  }

  async createMany(
    rows: Array<{
      flatId: string;
      billingPeriod: string;
      amountPaise: number;
      dueDate: Date;
      createdByUserId: string;
    }>,
  ): Promise<number> {
    if (rows.length === 0) {
      return 0;
    }
    try {
      const result = await this.prisma.maintenanceBill.createMany({
        data: rows.map((row) => ({
          ...row,
          status: MaintenanceBillStatus.PENDING,
        })),
        skipDuplicates: true,
      });
      return result.count;
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(id: string): Promise<MaintenanceBillDomain | null> {
    const row = await this.prisma.maintenanceBill.findUnique({
      where: { id },
      include: WITH_FLAT,
    });
    return row ? toBill(row) : null;
  }

  async list(filter: BillListFilter): Promise<MaintenanceBillDomain[]> {
    const where: Prisma.MaintenanceBillWhereInput = {};
    if (filter.billingPeriod) {
      where.billingPeriod = filter.billingPeriod;
    }
    if (filter.status) {
      where.status = filter.status;
    }
    if (filter.flatId) {
      where.flatId = filter.flatId;
    }
    const rows = await this.prisma.maintenanceBill.findMany({
      where,
      include: WITH_FLAT,
      orderBy: [{ billingPeriod: 'desc' }, { createdAt: 'desc' }],
      take: 500,
    });
    return rows.map(toBill);
  }

  async listByFlat(flatId: string): Promise<MaintenanceBillDomain[]> {
    return this.list({ flatId });
  }

  async recordPayment(
    id: string,
    paymentAmountPaise: number,
    paymentRef: string | null,
    paidAt: Date,
    statusFor: (
      paidPaise: number,
      amountPaise: number,
      dueDate: Date,
    ) => MaintenanceBillStatus,
  ): Promise<'missing' | 'overpay' | MaintenanceBillDomain> {
    return this.prisma.$transaction((tx) =>
      applyPayment(tx, id, paymentAmountPaise, paymentRef, paidAt, statusFor),
    );
  }

  async unpaidBills(): Promise<MaintenanceBillDomain[]> {
    const rows = await this.prisma.maintenanceBill.findMany({
      where: {
        status: {
          in: [
            MaintenanceBillStatus.PENDING,
            MaintenanceBillStatus.PARTIAL,
            MaintenanceBillStatus.OVERDUE,
          ],
        },
      },
      include: WITH_FLAT,
      orderBy: { dueDate: 'asc' },
      take: 2000,
    });
    return rows.map(toBill).filter((bill) => bill.paidPaise < bill.amountPaise);
  }

  async outstandingForFlat(flatId: string): Promise<number> {
    const rows = await this.prisma.maintenanceBill.findMany({
      where: { flatId },
      select: { amountPaise: true, paidPaise: true },
    });
    return rows.reduce(
      (sum, row) => sum + Math.max(0, row.amountPaise - row.paidPaise),
      0,
    );
  }

  async sumPaidPaise(billingPeriod?: string): Promise<number> {
    const result = await this.prisma.maintenanceBill.aggregate({
      where: billingPeriod ? { billingPeriod } : undefined,
      _sum: { paidPaise: true },
    });
    return result._sum.paidPaise ?? 0;
  }
}

type Tx = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];

async function applyPayment(
  tx: Tx,
  id: string,
  paymentAmountPaise: number,
  paymentRef: string | null,
  paidAt: Date,
  statusFor: (
    paidPaise: number,
    amountPaise: number,
    dueDate: Date,
  ) => MaintenanceBillStatus,
): Promise<'missing' | 'overpay' | MaintenanceBillDomain> {
  const current = await tx.maintenanceBill.findUnique({ where: { id } });
  if (!current) {
    return 'missing';
  }
  const nextPaid = current.paidPaise + paymentAmountPaise;
  if (nextPaid > current.amountPaise) {
    return 'overpay';
  }
  return toBill(
    await tx.maintenanceBill.update({
      where: { id },
      data: {
        paidPaise: nextPaid,
        paymentRef,
        paidAt,
        status: statusFor(nextPaid, current.amountPaise, current.dueDate),
      },
      include: WITH_FLAT,
    }),
  );
}
