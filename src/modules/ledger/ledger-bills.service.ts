import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { istDateOnly, parseIsoDate } from '../../common/time/ist-date.js';
import {
  GenerateBillsDto,
  ListBillsQueryDto,
  RecordPaymentDto,
} from './dto/ledger.dto.js';
import { assertBillReaders, assertTreasurer } from './ledger-access.js';
import { LedgerBillsRepository } from './ledger-bills.repository.js';
import { deriveBillStatus, withDerivedStatus } from './ledger-status.js';
import { LedgerRoleMapper } from './mappers/ledger-role.mapper.js';
import type {
  GenerateBillsResult,
  MaintenanceBillDto,
} from './ledger.types.js';

@Injectable()
export class LedgerBillsService {
  private readonly mapper = new LedgerRoleMapper();

  constructor(
    private readonly bills: LedgerBillsRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async generate(
    user: AuthenticatedUser,
    dto: GenerateBillsDto,
  ): Promise<GenerateBillsResult> {
    assertTreasurer(user);
    const flatIds = await this.resolveFlatIds(dto.flatIds);
    const billed = await this.bills.billedFlatIds(dto.billingPeriod, flatIds);
    const pending = flatIds.filter((id) => !billed.has(id));
    const createdCount = await this.bills.createMany(
      pending.map((flatId) => ({
        flatId,
        billingPeriod: dto.billingPeriod,
        amountPaise: dto.amountPaise,
        dueDate: parseIsoDate(dto.dueDate),
        createdByUserId: user.id,
      })),
    );
    const skippedCount = flatIds.length - createdCount;
    await this.audit.record({
      actorId: user.id,
      action: 'MAINTENANCE_BILLS_GENERATED',
      resource: 'ledger/bills',
      metadata: { billingPeriod: dto.billingPeriod, createdCount, skippedCount },
    });
    return { createdCount, skippedCount };
  }

  async list(
    user: AuthenticatedUser,
    query: ListBillsQueryDto,
  ): Promise<MaintenanceBillDto[]> {
    assertBillReaders(user);
    const today = istDateOnly();
    const rows = await this.bills.list({
      billingPeriod: query.billingPeriod,
      flatId: query.flatId,
    });
    return rows
      .map((row) => withDerivedStatus(row, today))
      .filter((row) => !query.status || row.status === query.status)
      .map((row) => this.mapper.mapBill(user.role, row));
  }

  async recordPayment(
    user: AuthenticatedUser,
    id: string,
    dto: RecordPaymentDto,
  ): Promise<MaintenanceBillDto> {
    assertTreasurer(user);
    const today = istDateOnly();
    const saved = await this.persistPayment(id, dto, today);
    await this.audit.record({
      actorId: user.id,
      action: 'MAINTENANCE_PAYMENT_RECORDED',
      resource: `ledger/bills/${id}`,
      metadata: { billId: id, paymentAmountPaise: dto.paymentAmountPaise },
    });
    return this.mapper.mapBill(user.role, withDerivedStatus(saved, today));
  }

  private async persistPayment(
    id: string,
    dto: RecordPaymentDto,
    today: Date,
  ) {
    const result = await this.bills.recordPayment(
      id,
      dto.paymentAmountPaise,
      dto.paymentRef ?? null,
      dto.paidAt ? new Date(dto.paidAt) : new Date(),
      (paid, amount, due) => deriveBillStatus(amount, paid, due, today),
    );
    if (result === 'missing') {
      throw new NotFoundException('Maintenance bill not found');
    }
    if (result === 'overpay') {
      throw new BadRequestException({
        code: 'OVERPAYMENT',
        message: 'paymentAmountPaise exceeds outstanding balance',
      });
    }
    return result;
  }

  private async resolveFlatIds(flatIds: string[] | undefined): Promise<string[]> {
    if (!flatIds || flatIds.length === 0) {
      return this.bills.listFlatIds();
    }
    const found = await this.bills.existingFlatIds(flatIds);
    if (found.length !== flatIds.length) {
      throw new BadRequestException({
        code: 'INVALID_FLAT',
        message: 'One or more flatIds do not exist',
      });
    }
    return found;
  }
}
