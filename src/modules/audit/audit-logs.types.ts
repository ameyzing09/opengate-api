import { Role } from '../../common/enums/role.enum.js';

export type AuditMetadata = Record<string, unknown>;

export type AuditLogRecord = {
  id: string;
  actorId: string | null;
  action: string;
  resource: string;
  metadata: AuditMetadata | null;
  createdAt: Date;
};

export type AuditLogDomain = AuditLogRecord & {
  /** Current role of the actor, resolved from the users table. */
  actorRole: Role | null;
};

export type AuditLogFilter = {
  action?: string;
  /** Pre-resolved actor ids when filtering by actorRole. */
  actorIds?: string[];
  from?: Date;
  to?: Date;
};

export type AuditLogDto = {
  id: string;
  actorId: string | null;
  actorRole: Role | null;
  action: string;
  resource: string;
  metadata: AuditMetadata | null;
  createdAt: string;
};
