export interface AuditRecordInput {
  actorId?: string;
  action: string;
  resource: string;
  metadata?: Record<string, unknown>;
}

export interface IAuditLogger {
  record(entry: AuditRecordInput): Promise<void>;
}

export const AUDIT_LOGGER = Symbol('IAuditLogger');