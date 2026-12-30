import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { PINO_REDACT_PATHS } from './common/logging/pino-redact.config.js';
import { AiWorkerModule } from './infrastructure/ai-worker/ai-worker.module.js';
import { AuditModule } from './infrastructure/audit/audit.module.js';
import { DatabaseModule } from './infrastructure/database/database.module.js';
import { AuditLogsModule } from './modules/audit/audit-logs.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AmenitiesModule } from './modules/amenities/amenities.module.js';
import { DailyHelpModule } from './modules/daily-help/daily-help.module.js';
import { DirectoryModule } from './modules/directory/directory.module.js';
import { GateModule } from './modules/gate/gate.module.js';
import { HelpdeskModule } from './modules/helpdesk/helpdesk.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { HandoverModule } from './modules/handover/handover.module.js';
import { KycModule } from './modules/kyc/kyc.module.js';
import { LedgerModule } from './modules/ledger/ledger.module.js';
import { NoticesModule } from './modules/notices/notices.module.js';
import { OnboardingModule } from './modules/onboarding/onboarding.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PollsModule } from './modules/polls/polls.module.js';
import { VehiclesModule } from './modules/vehicles/vehicles.module.js';
import { VendorsModule } from './modules/vendors/vendors.module.js';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        redact: {
          paths: [...PINO_REDACT_PATHS],
          censor: '[REDACTED]',
        },
      },
    }),
    DatabaseModule,
    AuditModule,
    AiWorkerModule,
    HealthModule,
    AuthModule,
    OnboardingModule,
    GateModule,
    NoticesModule,
    NotificationsModule,
    PollsModule,
    AuditLogsModule,
    DailyHelpModule,
    VehiclesModule,
    HelpdeskModule,
    AmenitiesModule,
    DirectoryModule,
    KycModule,
    HandoverModule,
    VendorsModule,
    LedgerModule,
  ],
})
export class AppModule {}
