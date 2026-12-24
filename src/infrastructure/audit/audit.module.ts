import { Module } from '@nestjs/common';
import { AUDIT_LOGGER } from '../../common/interfaces/audit-logger.interface.js';
import { PostgresAuditLogger } from './postgres-audit.logger.js';

@Module({
  providers: [
    PostgresAuditLogger,
    { provide: AUDIT_LOGGER, useExisting: PostgresAuditLogger },
  ],
  exports: [AUDIT_LOGGER, PostgresAuditLogger],
})
export class AuditModule {}