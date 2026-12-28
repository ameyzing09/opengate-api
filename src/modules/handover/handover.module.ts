import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { StorageModule } from '../../infrastructure/storage/storage.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { HandoverController } from './handover.controller.js';
import { HandoverDocumentRepository } from './handover-document.repository.js';
import { HandoverDocumentService } from './handover-document.service.js';
import { HandoverEligibleUsersRepository } from './handover-eligible-users.repository.js';
import { HandoverEligibleUsersService } from './handover-eligible-users.service.js';
import { HandoverStorageService } from './handover-storage.service.js';
import { HandoverTransferRepository } from './handover-transfer.repository.js';
import { HandoverTransferService } from './handover-transfer.service.js';

@Module({
  imports: [AuditModule, AuthModule, StorageModule],
  controllers: [HandoverController],
  providers: [
    HandoverDocumentService,
    HandoverTransferService,
    HandoverEligibleUsersService,
    HandoverStorageService,
    HandoverDocumentRepository,
    HandoverTransferRepository,
    HandoverEligibleUsersRepository,
    RbacGuard,
  ],
})
export class HandoverModule {}
