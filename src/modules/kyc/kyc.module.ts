import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { StorageModule } from '../../infrastructure/storage/storage.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { KycController } from './kyc.controller.js';
import { KycDocumentRepository } from './kyc-document.repository.js';
import { KycDocumentService } from './kyc-document.service.js';
import { KycLeaseRepository } from './kyc-lease.repository.js';
import { KycLeaseService } from './kyc-lease.service.js';
import { KycStorageService } from './kyc-storage.service.js';

@Module({
  imports: [AuditModule, AuthModule, StorageModule],
  controllers: [KycController],
  providers: [
    KycLeaseService,
    KycDocumentService,
    KycStorageService,
    KycLeaseRepository,
    KycDocumentRepository,
    RbacGuard,
  ],
})
export class KycModule {}
