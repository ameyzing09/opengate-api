import { Injectable } from '@nestjs/common';
import type { OccupancyStatus } from '../../common/enums/occupancy-status.enum.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { OnboardingDb } from './onboarding-db.js';

export type FlatRef = { id: string; wing: string; flatNumber: string };

@Injectable()
export class OnboardingFlatRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async findById(id: string): Promise<FlatRef | null> {
    return this.prisma.flat.findUnique({
      where: { id },
      select: { id: true, wing: true, flatNumber: true },
    });
  }

  async findByWingNumber(
    wing: string,
    flatNumber: string,
    client: OnboardingDb = this.prisma,
  ): Promise<FlatRef | null> {
    return client.flat.findUnique({
      where: { wing_flatNumber: { wing, flatNumber } },
      select: { id: true, wing: true, flatNumber: true },
    });
  }

  async listStructure(): Promise<Array<{ wing: string; flatNumber: string }>> {
    return this.prisma.flat.findMany({
      select: { wing: true, flatNumber: true },
      orderBy: [{ wing: 'asc' }, { flatNumber: 'asc' }],
    });
  }

  async existingKeys(): Promise<Set<string>> {
    const rows = await this.listStructure();
    return new Set(rows.map((row) => `${row.wing}|${row.flatNumber}`));
  }

  async createMany(
    flats: Array<{ wing: string; flatNumber: string }>,
  ): Promise<number> {
    const result = await this.prisma.flat.createMany({
      data: flats,
      skipDuplicates: true,
    });
    return result.count;
  }

  async setOccupancy(
    flatId: string,
    occupancyStatus: OccupancyStatus,
    client: OnboardingDb = this.prisma,
  ): Promise<void> {
    await client.flat.update({
      where: { id: flatId },
      data: { occupancyStatus },
    });
  }

  async count(): Promise<number> {
    return this.prisma.flat.count();
  }

  async countActivated(): Promise<number> {
    return this.prisma.flat.count({
      where: { users: { some: { role: 'RESIDENT' } } },
    });
  }
}
