import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { StorageModule } from '../../infrastructure/storage/storage.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { LedgerBillsRepository } from './ledger-bills.repository.js';
import { LedgerBillsService } from './ledger-bills.service.js';
import { LedgerController } from './ledger.controller.js';
import { LedgerDefaultersService } from './ledger-defaulters.service.js';
import { LedgerExpensesRepository } from './ledger-expenses.repository.js';
import { LedgerExpensesService } from './ledger-expenses.service.js';
import { LedgerNocRepository } from './ledger-noc.repository.js';
import { LedgerNocService } from './ledger-noc.service.js';
import { LedgerStorageService } from './ledger-storage.service.js';

@Module({
  imports: [AuditModule, AuthModule, StorageModule],
  controllers: [LedgerController],
  providers: [
    LedgerBillsService,
    LedgerDefaultersService,
    LedgerExpensesService,
    LedgerNocService,
    LedgerStorageService,
    LedgerBillsRepository,
    LedgerExpensesRepository,
    LedgerNocRepository,
    RbacGuard,
  ],
})
export class LedgerModule {}
