import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { StorageModule } from '../../infrastructure/storage/storage.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { HelpdeskController } from './helpdesk.controller.js';
import { HelpdeskLifecycleService } from './helpdesk-lifecycle.service.js';
import { HelpdeskPhotoService } from './helpdesk-photo.service.js';
import { HelpdeskRepository } from './helpdesk.repository.js';
import { HelpdeskService } from './helpdesk.service.js';

@Module({
  imports: [AuditModule, AuthModule, StorageModule],
  controllers: [HelpdeskController],
  providers: [
    HelpdeskService,
    HelpdeskLifecycleService,
    HelpdeskPhotoService,
    HelpdeskRepository,
    RbacGuard,
  ],
})
export class HelpdeskModule {}
