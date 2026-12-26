import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { DailyHelpAttendanceRepository } from './daily-help-attendance.repository.js';
import { DailyHelpAttendanceService } from './daily-help-attendance.service.js';
import { DailyHelpController } from './daily-help.controller.js';
import { DailyHelpRepository } from './daily-help.repository.js';
import { DailyHelpService } from './daily-help.service.js';

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [DailyHelpController],
  providers: [
    DailyHelpService,
    DailyHelpAttendanceService,
    DailyHelpRepository,
    DailyHelpAttendanceRepository,
    RbacGuard,
  ],
})
export class DailyHelpModule {}
