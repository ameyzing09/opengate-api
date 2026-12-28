import { Injectable } from '@nestjs/common';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toContract, toServiceLog } from './vendors-row.mapper.js';
import type {
  CreateContractInput,
  CreateServiceLogInput,
  VendorAmcContractDomain,
  VendorServiceLogDomain,
} from './vendors.types.js';

@Injectable()
export class VendorContractsRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async createContract(
    input: CreateContractInput,
  ): Promise<VendorAmcContractDomain> {
    try {
      return toContract(
        await this.prisma.vendorAmcContract.create({
          data: input,
          include: { vendor: { select: { name: true } } },
        }),
      );
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async listContracts(vendorId: string): Promise<VendorAmcContractDomain[]> {
    const rows = await this.prisma.vendorAmcContract.findMany({
      where: { vendorId },
      include: { vendor: { select: { name: true } } },
      orderBy: { endDate: 'asc' },
      take: 200,
    });
    return rows.map(toContract);
  }

  async findContract(
    id: string,
  ): Promise<VendorAmcContractDomain | null> {
    const row = await this.prisma.vendorAmcContract.findUnique({
      where: { id },
      include: { vendor: { select: { name: true } } },
    });
    return row ? toContract(row) : null;
  }

  async listExpiring(until: Date): Promise<VendorAmcContractDomain[]> {
    const rows = await this.prisma.vendorAmcContract.findMany({
      where: { isActive: true, endDate: { lte: until } },
      include: { vendor: { select: { name: true } } },
      orderBy: { endDate: 'asc' },
      take: 200,
    });
    return rows.map(toContract);
  }

  async createLog(
    input: CreateServiceLogInput,
  ): Promise<VendorServiceLogDomain> {
    try {
      return toServiceLog(
        await this.prisma.vendorServiceLog.create({ data: input }),
      );
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async listLogs(vendorId: string): Promise<VendorServiceLogDomain[]> {
    const rows = await this.prisma.vendorServiceLog.findMany({
      where: { vendorId },
      orderBy: { servicedAt: 'desc' },
      take: 200,
    });
    return rows.map(toServiceLog);
  }
}
