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
import { GateModule } from './modules/gate/gate.module.js';
import { HelpdeskModule } from './modules/helpdesk/helpdesk.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { NoticesModule } from './modules/notices/notices.module.js';
import { PollsModule } from './modules/polls/polls.module.js';
import { VehiclesModule } from './modules/vehicles/vehicles.module.js';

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
    GateModule,
    NoticesModule,
    PollsModule,
    AuditLogsModule,
    DailyHelpModule,
    VehiclesModule,
    HelpdeskModule,
    AmenitiesModule,
  ],
})
export class AppModule {}
