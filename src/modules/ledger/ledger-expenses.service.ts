import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { parseIsoDate } from '../../common/time/ist-date.js';
import {
  CreateExpenseDto,
  LedgerSummaryQueryDto,
  ListExpensesQueryDto,
} from './dto/ledger.dto.js';
import { assertTransparentReader, assertTreasurer } from './ledger-access.js';
import { LedgerBillsRepository } from './ledger-bills.repository.js';
import { LedgerExpensesRepository } from './ledger-expenses.repository.js';
import { LedgerStorageService } from './ledger-storage.service.js';
import { LedgerRoleMapper } from './mappers/ledger-role.mapper.js';
import type { LedgerMultipart } from './read-ledger-upload.util.js';
import type {
  LedgerSummaryDto,
  SocietyExpenseDto,
} from './ledger.types.js';

@Injectable()
export class LedgerExpensesService {
  private readonly mapper = new LedgerRoleMapper();

  constructor(
    private readonly expenses: LedgerExpensesRepository,
    private readonly bills: LedgerBillsRepository,
    private readonly storage: LedgerStorageService,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async list(
    user: AuthenticatedUser,
    query: ListExpensesQueryDto,
  ): Promise<SocietyExpenseDto[]> {
    assertTransparentReader(user);
    const rows = await this.expenses.list(query);
    return this.mapper.mapExpenseList(user.role, rows);
  }

  async summary(
    user: AuthenticatedUser,
    query: LedgerSummaryQueryDto,
  ): Promise<LedgerSummaryDto> {
    assertTransparentReader(user);
    const totalCollectedPaise = await this.bills.sumPaidPaise(query.month);
    const totalExpensesPaise = await this.expenses.sumAmountPaise(query.month);
    return {
      totalCollectedPaise,
      totalExpensesPaise,
      netBalancePaise: totalCollectedPaise - totalExpensesPaise,
    };
  }

  async create(
    user: AuthenticatedUser,
    dto: CreateExpenseDto,
    file?: { body: Buffer; fileName: string | undefined },
  ): Promise<SocietyExpenseDto> {
    assertTreasurer(user);
    const receipt = file
      ? await this.storage.upload(file.body, file.fileName)
      : null;
    const record = await this.expenses.create({
      title: dto.title,
      category: dto.category,
      vendorName: dto.vendorName,
      amountPaise: dto.amountPaise,
      expenseDate: parseIsoDate(dto.expenseDate),
      paymentMode: dto.paymentMode,
      referenceNumber: dto.referenceNumber ?? null,
      receiptFileName: receipt?.fileName ?? null,
      receiptMimeType: receipt?.mimeType ?? null,
      receiptStorageKey: receipt?.storageKey ?? null,
      loggedByUserId: user.id,
    });
    await this.auditExpense(user, record.id);
    return this.mapper.mapForRole(user.role, record);
  }

  async createFromMultipart(
    user: AuthenticatedUser,
    payload: LedgerMultipart,
  ): Promise<SocietyExpenseDto> {
    const dto = await this.parseFields(payload.fields);
    const file = payload.file
      ? { body: payload.file, fileName: payload.fileName }
      : undefined;
    return this.create(user, dto, file);
  }

  async createFromJson(
    user: AuthenticatedUser,
    body: unknown,
  ): Promise<SocietyExpenseDto> {
    const dto = plainToInstance(CreateExpenseDto, body ?? {});
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length > 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Invalid expense fields',
      });
    }
    return this.create(user, dto);
  }

  async attachReceipt(
    user: AuthenticatedUser,
    id: string,
    body: Buffer,
    fileName: string | undefined,
  ): Promise<SocietyExpenseDto> {
    assertTreasurer(user);
    const existing = await this.expenses.findById(id);
    if (!existing) {
      throw new NotFoundException('Expense not found');
    }
    const stored = await this.storage.upload(body, fileName);
    const saved = await this.expenses.attachReceipt(id, {
      receiptFileName: stored.fileName,
      receiptMimeType: stored.mimeType,
      receiptStorageKey: stored.storageKey,
    });
    await this.auditExpense(user, id);
    return this.mapper.mapForRole(user.role, saved);
  }

  async streamReceipt(
    user: AuthenticatedUser,
    id: string,
  ): Promise<{ body: Buffer; contentType: string; fileName: string }> {
    assertTransparentReader(user);
    const expense = await this.expenses.findById(id);
    if (!expense?.receiptStorageKey) {
      throw new NotFoundException('Receipt not found');
    }
    const object = await this.storage.fetch(expense.receiptStorageKey);
    return {
      body: object.body,
      contentType: expense.receiptMimeType ?? object.contentType,
      fileName: expense.receiptFileName ?? 'receipt',
    };
  }

  private async parseFields(
    fields: Record<string, string>,
  ): Promise<CreateExpenseDto> {
    const dto = plainToInstance(CreateExpenseDto, fields);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length > 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Invalid expense fields',
      });
    }
    return dto;
  }

  private async auditExpense(
    user: AuthenticatedUser,
    expenseId: string,
  ): Promise<void> {
    await this.audit.record({
      actorId: user.id,
      action: 'EXPENSE_LOGGED',
      resource: `ledger/expenses/${expenseId}`,
      metadata: { expenseId },
    });
  }
}
