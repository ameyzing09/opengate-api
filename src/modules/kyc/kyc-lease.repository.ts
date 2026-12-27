import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { KycVerificationStatus } from '../../common/enums/kyc.enum.js';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toLease } from './kyc-row.mapper.js';
import type {
  CreateLeaseInput,
  LeaseListFilter,
  TenantLeaseDomain,
} from './kyc.types.js';

const WITH_FLAT = { flat: true } as const;
const LIST_LIMIT = 200;

@Injectable()
export class KycLeaseRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: CreateLeaseInput): Promise<TenantLeaseDomain> {
    try {
      const row = await this.prisma.tenantLease.create({
        data: input,
        include: WITH_FLAT,
      });
      return toLease(row);
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(id: string): Promise<TenantLeaseDomain | null> {
    const row = await this.prisma.tenantLease.findUnique({
      where: { id },
      include: WITH_FLAT,
    });
    return row ? toLease(row) : null;
  }

  async list(filter: LeaseListFilter): Promise<TenantLeaseDomain[]> {
    const where: Prisma.TenantLeaseWhereInput = {};
    if (filter.flatId) {
      where.flatId = filter.flatId;
    }
    if (filter.status) {
      where.verificationStatus = filter.status;
    }
    const rows = await this.prisma.tenantLease.findMany({
      where,
      include: WITH_FLAT,
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
    });
    return rows.map(toLease);
  }

  async listExpiring(until: Date): Promise<TenantLeaseDomain[]> {
    const rows = await this.prisma.tenantLease.findMany({
      where: {
        isActive: true,
        verificationStatus: {
          in: [KycVerificationStatus.PENDING, KycVerificationStatus.VERIFIED],
        },
        leaseEndDate: { lte: until },
      },
      include: WITH_FLAT,
      orderBy: { leaseEndDate: 'asc' },
      take: LIST_LIMIT,
    });
    return rows.map(toLease);
  }

  async review(
    id: string,
    patch: {
      verificationStatus: KycVerificationStatus;
      rejectionReason: string | null;
      verifiedByUserId: string;
      verifiedAt: Date;
    },
  ): Promise<TenantLeaseDomain> {
    const row = await this.prisma.tenantLease.update({
      where: { id },
      data: patch,
      include: WITH_FLAT,
    });
    return toLease(row);
  }
}
