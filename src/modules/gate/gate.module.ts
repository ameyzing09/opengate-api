import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { GateController } from './gate.controller.js';
import { GatePassRepository } from './gate-pass.repository.js';
import { GatePassService } from './gate-pass.service.js';
import { GateRepository } from './gate.repository.js';
import { GateDecisionService } from './gate-decision.service.js';
import { GateService } from './gate.service.js';

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [GateController],
  providers: [
    GateService,
    GateDecisionService,
    GatePassService,
    GateRepository,
    GatePassRepository,
    RbacGuard,
  ],
})
export class GateModule {}
