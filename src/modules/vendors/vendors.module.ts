import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { VendorContractsRepository } from './vendor-contracts.repository.js';
import { VendorContractsService } from './vendor-contracts.service.js';
import { VendorsController } from './vendors.controller.js';
import { VendorsRepository } from './vendors.repository.js';
import { VendorsService } from './vendors.service.js';

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [VendorsController],
  providers: [
    VendorsService,
    VendorContractsService,
    VendorsRepository,
    VendorContractsRepository,
    RbacGuard,
  ],
})
export class VendorsModule {}
