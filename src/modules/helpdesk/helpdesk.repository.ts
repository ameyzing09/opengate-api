import { Injectable } from '@nestjs/common';
import type { Flat, HelpdeskTicket, Prisma } from '@prisma/client';
import {
  HelpdeskCategory,
  HelpdeskPriority,
  HelpdeskStatus,
} from '../../common/enums/helpdesk.enum.js';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  CreateTicketInput,
  HelpdeskTicketDomain,
  TicketListFilter,
  TicketPatch,
} from './helpdesk.types.js';

const WITH_FLAT = { flat: true } as const;

type TicketRow = HelpdeskTicket & { flat: Flat };

function toDomain(row: TicketRow): HelpdeskTicketDomain {
  return {
    id: row.id,
    ticketNumber: row.ticketNumber,
    flatId: row.flatId,
    wing: row.flat.wing,
    flatNumber: row.flat.flatNumber,
    raisedByUserId: row.raisedByUserId,
    category: row.category as HelpdeskCategory,
    priority: row.priority as HelpdeskPriority,
    status: row.status as HelpdeskStatus,
    title: row.title,
    description: row.description,
    issuePhotoKey: row.issuePhotoKey,
    assignedToName: row.assignedToName,
    assignedByUserId: row.assignedByUserId,
    resolutionNote: row.resolutionNote,
    resolutionPhotoKey: row.resolutionPhotoKey,
    resolvedAt: row.resolvedAt,
    rating: row.rating,
    ratingComment: row.ratingComment,
    ratedAt: row.ratedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class HelpdeskRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async nextTicketNumber(year: number): Promise<string> {
    const prefix = `HD-${year}-`;
    const latest = await this.prisma.helpdeskTicket.findFirst({
      where: { ticketNumber: { startsWith: prefix } },
      orderBy: { ticketNumber: 'desc' },
      select: { ticketNumber: true },
    });
    const seq = latest
      ? Number.parseInt(latest.ticketNumber.slice(prefix.length), 10) + 1
      : 1;
    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  async create(input: CreateTicketInput): Promise<HelpdeskTicketDomain> {
    try {
      const row = await this.prisma.helpdeskTicket.create({
        data: input,
        include: WITH_FLAT,
      });
      return toDomain(row);
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(id: string): Promise<HelpdeskTicketDomain | null> {
    const row = await this.prisma.helpdeskTicket.findUnique({
      where: { id },
      include: WITH_FLAT,
    });
    return row ? toDomain(row) : null;
  }

  async list(filter: TicketListFilter): Promise<HelpdeskTicketDomain[]> {
    const where: Prisma.HelpdeskTicketWhereInput = {};
    if (filter.flatId) {
      where.flatId = filter.flatId;
    }
    if (filter.status) {
      where.status = filter.status;
    }
    if (filter.category) {
      where.category = filter.category;
    }
    const rows = await this.prisma.helpdeskTicket.findMany({
      where,
      include: WITH_FLAT,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toDomain);
  }

  async update(id: string, patch: TicketPatch): Promise<HelpdeskTicketDomain> {
    const row = await this.prisma.helpdeskTicket.update({
      where: { id },
      data: patch,
      include: WITH_FLAT,
    });
    return toDomain(row);
  }

  async updateIfStatus(
    id: string,
    expected: HelpdeskStatus,
    patch: TicketPatch,
  ): Promise<HelpdeskTicketDomain | null> {
    const result = await this.prisma.helpdeskTicket.updateMany({
      where: { id, status: expected },
      data: patch,
    });
    if (result.count === 0) {
      return null;
    }
    return this.findById(id);
  }
}
