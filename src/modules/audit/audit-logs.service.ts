import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import type { Paginated } from '../../common/pagination/paginated.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { AuditLogsRepository } from './audit-logs.repository.js';
import type {
  AuditLogDomain,
  AuditLogDto,
  AuditLogFilter,
} from './audit-logs.types.js';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto.js';
import { AuditLogRoleMapper } from './mappers/audit-log-role.mapper.js';

@Injectable()
export class AuditLogsService {
  private readonly mapper = new AuditLogRoleMapper();

  constructor(private readonly auditLogsRepository: AuditLogsRepository) {}

  async list(
    user: AuthenticatedUser,
    query: ListAuditLogsQueryDto,
  ): Promise<Paginated<AuditLogDto>> {
    if (user.role !== Role.CHAIRMAN) {
      throw new ForbiddenException('Audit logs are restricted to the Chairman');
    }
    const filter = await this.buildFilter(query);
    const { rows, total } = await this.auditLogsRepository.listPage(
      filter,
      query.page,
      query.limit,
    );
    const actorIds = [
      ...new Set(rows.flatMap((row) => (row.actorId ? [row.actorId] : []))),
    ];
    const roles = await this.auditLogsRepository.rolesForActors(actorIds);
    const domains: AuditLogDomain[] = rows.map((row) => ({
      ...row,
      actorRole: row.actorId ? (roles.get(row.actorId) ?? null) : null,
    }));
    return {
      items: this.mapper.mapList(user.role, domains),
      page: query.page,
      limit: query.limit,
      total,
    };
  }

  private async buildFilter(
    query: ListAuditLogsQueryDto,
  ): Promise<AuditLogFilter> {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from > to) {
      throw new BadRequestException('"from" must not be after "to"');
    }
    const actorIds = query.actorRole
      ? await this.auditLogsRepository.userIdsWithRole(query.actorRole)
      : undefined;
    return { action: query.action, actorIds, from, to };
  }
}
