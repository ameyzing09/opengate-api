import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  AuditRecordInput,
  IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import { PrismaService } from '../database/prisma.service.js';

@Injectable()
export class PostgresAuditLogger implements IAuditLogger {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditRecordInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        action: entry.action,
        resource: entry.resource,
        metadata: entry.metadata as Prisma.InputJsonValue | undefined,
      },
    });
  }
}