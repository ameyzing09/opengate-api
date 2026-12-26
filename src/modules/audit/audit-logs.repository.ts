import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Role } from '../../common/enums/role.enum.js';
import { skipFor } from '../../common/pagination/paginated.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  AuditLogFilter,
  AuditLogRecord,
  AuditMetadata,
} from './audit-logs.types.js';

function toMetadata(value: Prisma.JsonValue | null): AuditMetadata | null {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value;
  }
  return null;
}

/** Read-only: this repository deliberately exposes no write operations. */
@Injectable()
export class AuditLogsRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async userIdsWithRole(role: Role): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: { role },
      select: { id: true },
    });
    return users.map((user) => user.id);
  }

  async rolesForActors(actorIds: string[]): Promise<Map<string, Role>> {
    const users = await this.prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, role: true },
    });
    return new Map(users.map((user) => [user.id, user.role as Role]));
  }

  async listPage(
    filter: AuditLogFilter,
    page: number,
    limit: number,
  ): Promise<{ rows: AuditLogRecord[]; total: number }> {
    const where = this.buildWhere(filter);
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: skipFor(page, limit),
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return {
      rows: rows.map((row) => ({ ...row, metadata: toMetadata(row.metadata) })),
      total,
    };
  }

  private buildWhere(filter: AuditLogFilter): Prisma.AuditLogWhereInput {
    const createdAt: Prisma.DateTimeFilter = {};
    if (filter.from) {
      createdAt.gte = filter.from;
    }
    if (filter.to) {
      createdAt.lte = filter.to;
    }
    return {
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.actorIds ? { actorId: { in: filter.actorIds } } : {}),
      ...(filter.from || filter.to ? { createdAt } : {}),
    };
  }
}
