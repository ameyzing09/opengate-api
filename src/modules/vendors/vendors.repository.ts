import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toVendor } from './vendors-row.mapper.js';
import type {
  CreateVendorInput,
  UpdateVendorInput,
  VendorDomain,
  VendorListFilter,
} from './vendors.types.js';

const ACTIVE_CONTRACTS = {
  _count: { select: { contracts: { where: { isActive: true } } } },
} as const;

@Injectable()
export class VendorsRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: CreateVendorInput): Promise<VendorDomain> {
    try {
      return toVendor(
        await this.prisma.vendor.create({
          data: input,
          include: ACTIVE_CONTRACTS,
        }),
      );
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(id: string): Promise<VendorDomain | null> {
    const row = await this.prisma.vendor.findUnique({
      where: { id },
      include: ACTIVE_CONTRACTS,
    });
    return row ? toVendor(row) : null;
  }

  async list(filter: VendorListFilter): Promise<VendorDomain[]> {
    const where: Prisma.VendorWhereInput = {};
    if (filter.serviceCategory) {
      where.serviceCategory = filter.serviceCategory;
    }
    if (filter.q) {
      where.name = { contains: filter.q, mode: 'insensitive' };
    }
    const rows = await this.prisma.vendor.findMany({
      where,
      include: ACTIVE_CONTRACTS,
      orderBy: { name: 'asc' },
      take: 200,
    });
    return rows.map(toVendor);
  }

  async update(id: string, patch: UpdateVendorInput): Promise<VendorDomain> {
    return toVendor(
      await this.prisma.vendor.update({
        where: { id },
        data: patch,
        include: ACTIVE_CONTRACTS,
      }),
    );
  }
}
