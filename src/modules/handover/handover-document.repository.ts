import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { GovernanceDocVisibility } from '../../common/enums/governance.enum.js';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toGovernanceDoc } from './handover-row.mapper.js';
import type {
  CreateGovernanceDocInput,
  GovernanceDocDomain,
  GovernanceDocListFilter,
} from './handover.types.js';

@Injectable()
export class HandoverDocumentRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: CreateGovernanceDocInput): Promise<GovernanceDocDomain> {
    try {
      return toGovernanceDoc(
        await this.prisma.governanceDocument.create({ data: input }),
      );
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(id: string): Promise<GovernanceDocDomain | null> {
    const row = await this.prisma.governanceDocument.findUnique({
      where: { id },
    });
    return row ? toGovernanceDoc(row) : null;
  }

  async list(filter: GovernanceDocListFilter): Promise<GovernanceDocDomain[]> {
    const where: Prisma.GovernanceDocumentWhereInput = {};
    if (filter.publicOnly) {
      where.visibility = GovernanceDocVisibility.PUBLIC;
      where.isArchived = false;
    } else {
      if (filter.category) {
        where.category = filter.category;
      }
      if (filter.visibility) {
        where.visibility = filter.visibility;
      }
    }
    if (filter.category && filter.publicOnly) {
      where.category = filter.category;
    }
    const rows = await this.prisma.governanceDocument.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map(toGovernanceDoc);
  }

  async archive(id: string): Promise<GovernanceDocDomain> {
    return toGovernanceDoc(
      await this.prisma.governanceDocument.update({
        where: { id },
        data: { isArchived: true },
      }),
    );
  }
}
