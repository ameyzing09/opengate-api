import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type { AuditLogDomain, AuditLogDto } from '../audit-logs.types.js';
import { redactMetadata } from './redact-metadata.util.js';

/** Audit logs are Chairman-only; every other role is rejected. */
export class AuditLogRoleMapper extends BaseRoleMapper<
  AuditLogDomain,
  AuditLogDto
> {
  override mapForRole(role: Role, domain: AuditLogDomain): AuditLogDto {
    if (role !== Role.CHAIRMAN) {
      throw new ForbiddenException('Audit logs are restricted to the Chairman');
    }
    return this.forCommittee(domain);
  }

  mapList(role: Role, logs: AuditLogDomain[]): AuditLogDto[] {
    return logs.map((log) => this.mapForRole(role, log));
  }

  protected forCommittee(domain: AuditLogDomain): AuditLogDto {
    return {
      id: domain.id,
      actorId: domain.actorId,
      actorRole: domain.actorRole,
      action: domain.action,
      resource: domain.resource,
      metadata: redactMetadata(domain.metadata),
      createdAt: domain.createdAt.toISOString(),
    };
  }

  protected forGuard(): AuditLogDto {
    throw new ForbiddenException('Audit logs are restricted to the Chairman');
  }

  protected forResident(): AuditLogDto {
    throw new ForbiddenException('Audit logs are restricted to the Chairman');
  }
}
