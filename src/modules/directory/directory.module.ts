import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { DirectoryController } from './directory.controller.js';
import { DirectoryMutateService } from './directory-mutate.service.js';
import { DirectoryRepository } from './directory.repository.js';
import { DirectoryService } from './directory.service.js';

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [DirectoryController],
  providers: [
    DirectoryService,
    DirectoryMutateService,
    DirectoryRepository,
    RbacGuard,
  ],
})
export class DirectoryModule {}
