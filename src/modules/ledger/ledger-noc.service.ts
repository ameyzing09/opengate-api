import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { IssueNocDto } from './dto/ledger.dto.js';
import {
  assertNocReaders,
  assertTreasurer,
  requireResidentFlat,
} from './ledger-access.js';
import { LedgerBillsRepository } from './ledger-bills.repository.js';
import { LedgerNocRepository } from './ledger-noc.repository.js';
import { withDerivedStatus } from './ledger-status.js';
import { LedgerRoleMapper } from './mappers/ledger-role.mapper.js';
import { istDateOnly } from '../../common/time/ist-date.js';
import type { MyFlatLedgerDto, NocDto } from './ledger.types.js';

@Injectable()
export class LedgerNocService {
  private readonly mapper = new LedgerRoleMapper();

  constructor(
    private readonly nocs: LedgerNocRepository,
    private readonly bills: LedgerBillsRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async list(user: AuthenticatedUser): Promise<NocDto[]> {
    assertNocReaders(user);
    const rows = await this.nocs.list();
    return rows.map((row) => this.mapper.mapNoc(user.role, row));
  }

  async issue(
    user: AuthenticatedUser,
    flatId: string,
    dto: IssueNocDto,
  ): Promise<NocDto> {
    assertTreasurer(user);
    if (!(await this.nocs.flatExists(flatId))) {
      throw new NotFoundException('Flat not found');
    }
    const outstanding = await this.bills.outstandingForFlat(flatId);
    if (outstanding !== 0) {
      throw new ConflictException({
        code: 'PENDING_DUES_EXIST',
        message: 'Cannot issue NOC while unpaid dues exist',
      });
    }
    return this.persistNoc(user, flatId, dto.purpose);
  }

  private async persistNoc(
    user: AuthenticatedUser,
    flatId: string,
    purpose: string,
  ): Promise<NocDto> {
    const record = await this.nocs.create({
      nocNumber: await this.nocs.nextNumber(new Date().getUTCFullYear()),
      flatId,
      purpose,
      issuedByUserId: user.id,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'NOC_ISSUED',
      resource: `ledger/nocs/${record.id}`,
      metadata: { nocId: record.id, flatId, nocNumber: record.nocNumber },
    });
    return this.mapper.mapNoc(user.role, record);
  }

  async myFlat(user: AuthenticatedUser): Promise<MyFlatLedgerDto> {
    const flatId = requireResidentFlat(user);
    const today = istDateOnly();
    const bills = (await this.bills.listByFlat(flatId)).map((row) =>
      withDerivedStatus(row, today),
    );
    const nocs = await this.nocs.listByFlat(flatId);
    const totalBilledPaise = bills.reduce((sum, b) => sum + b.amountPaise, 0);
    const totalPaidPaise = bills.reduce((sum, b) => sum + b.paidPaise, 0);
    return {
      totalBilledPaise,
      totalPaidPaise,
      outstandingPaise: totalBilledPaise - totalPaidPaise,
      bills: bills.map((row) => this.mapper.mapBill(user.role, row)),
      nocs: nocs.map((row) => this.mapper.mapNoc(user.role, row)),
    };
  }
}
