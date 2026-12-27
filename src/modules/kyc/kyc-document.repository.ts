import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { KycVerificationStatus } from '../../common/enums/kyc.enum.js';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toDocument } from './kyc-row.mapper.js';
import type {
  CreateDocumentInput,
  DocumentListFilter,
  KycDocumentDomain,
} from './kyc.types.js';

@Injectable()
export class KycDocumentRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: CreateDocumentInput): Promise<KycDocumentDomain> {
    try {
      return toDocument(await this.prisma.kycDocument.create({ data: input }));
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(id: string): Promise<KycDocumentDomain | null> {
    const row = await this.prisma.kycDocument.findUnique({ where: { id } });
    return row ? toDocument(row) : null;
  }

  async list(filter: DocumentListFilter): Promise<KycDocumentDomain[]> {
    const where: Prisma.KycDocumentWhereInput = {};
    if (filter.flatId) {
      where.flatId = filter.flatId;
    }
    if (filter.status) {
      where.verificationStatus = filter.status;
    }
    const rows = await this.prisma.kycDocument.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map(toDocument);
  }

  async review(
    id: string,
    patch: {
      verificationStatus: KycVerificationStatus;
      reviewNote: string | null;
      reviewedByUserId: string;
      reviewedAt: Date;
    },
  ): Promise<KycDocumentDomain> {
    return toDocument(
      await this.prisma.kycDocument.update({ where: { id }, data: patch }),
    );
  }

  async flatExists(flatId: string): Promise<boolean> {
    const row = await this.prisma.flat.findUnique({
      where: { id: flatId },
      select: { id: true },
    });
    return Boolean(row);
  }
}
