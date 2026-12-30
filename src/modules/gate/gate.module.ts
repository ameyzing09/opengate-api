import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { StorageModule } from '../../infrastructure/storage/storage.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { GateController } from './gate.controller.js';
import { GateEventBus } from './gate-event-bus.js';
import { GateStreamController } from './gate-stream.controller.js';
import { GateStreamService } from './gate-stream.service.js';
import { GatePassRepository } from './gate-pass.repository.js';
import { GatePassService } from './gate-pass.service.js';
import { GatePhotoService } from './gate-photo.service.js';
import { GateRepository } from './gate.repository.js';
import { GateDecisionService } from './gate-decision.service.js';
import { GateService } from './gate.service.js';

@Module({
  imports: [AuditModule, AuthModule, StorageModule, NotificationsModule],
  controllers: [GateController, GateStreamController],
  providers: [
    GateService,
    GateEventBus,
    GateStreamService,
    GateDecisionService,
    GatePassService,
    GatePhotoService,
    GateRepository,
    GatePassRepository,
    RbacGuard,
  ],
})
export class GateModule {}
