import { Injectable } from '@nestjs/common';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { toNoc } from './ledger-row.mapper.js';
import type { NocDomain } from './ledger.types.js';

const WITH_FLAT = { flat: true } as const;

@Injectable()
export class LedgerNocRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async list(): Promise<NocDomain[]> {
    const rows = await this.prisma.nocCertificate.findMany({
      include: WITH_FLAT,
      orderBy: { issuedAt: 'desc' },
      take: 200,
    });
    return rows.map(toNoc);
  }

  async listByFlat(flatId: string): Promise<NocDomain[]> {
    const rows = await this.prisma.nocCertificate.findMany({
      where: { flatId },
      include: WITH_FLAT,
      orderBy: { issuedAt: 'desc' },
      take: 100,
    });
    return rows.map(toNoc);
  }

  async nextNumber(year: number): Promise<string> {
    const prefix = `NOC-${year}-`;
    const latest = await this.prisma.nocCertificate.findFirst({
      where: { nocNumber: { startsWith: prefix } },
      orderBy: { nocNumber: 'desc' },
      select: { nocNumber: true },
    });
    const seq = latest
      ? Number.parseInt(latest.nocNumber.slice(prefix.length), 10) + 1
      : 1;
    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  async create(input: {
    nocNumber: string;
    flatId: string;
    purpose: string;
    issuedByUserId: string;
  }): Promise<NocDomain> {
    try {
      return toNoc(
        await this.prisma.nocCertificate.create({
          data: input,
          include: WITH_FLAT,
        }),
      );
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async flatExists(flatId: string): Promise<boolean> {
    const row = await this.prisma.flat.findUnique({
      where: { id: flatId },
      select: { id: true },
    });
    return Boolean(row);
  }
}
