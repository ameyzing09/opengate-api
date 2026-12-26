import type { ValueProvider } from '@nestjs/common';
import { vi } from 'vitest';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../common/interfaces/audit-logger.interface.js';

const noopAudit: IAuditLogger = {
  record: vi.fn<IAuditLogger['record']>().mockResolvedValue(undefined),
};

export const noopAuditProvider: ValueProvider<IAuditLogger> = {
  provide: AUDIT_LOGGER,
  useValue: noopAudit,
};