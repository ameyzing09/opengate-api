import { Inject, Injectable } from '@nestjs/common';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { assertTreasurer } from './ledger-access.js';
import { LedgerBillsRepository } from './ledger-bills.repository.js';
import { toDefaulters } from './ledger-defaulters.js';
import type { DefaulterDto } from './ledger.types.js';

@Injectable()
export class LedgerDefaultersService {
  constructor(
    private readonly bills: LedgerBillsRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async list(user: AuthenticatedUser): Promise<DefaulterDto[]> {
    assertTreasurer(user);
    const unpaid = await this.bills.unpaidBills();
    const data = toDefaulters(unpaid);
    await this.audit.record({
      actorId: user.id,
      action: 'DEFAULTER_LIST_VIEWED',
      resource: 'ledger/defaulters',
      metadata: { count: data.length },
    });
    return data;
  }
}
