import { Injectable } from '@nestjs/common';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { OnboardingDb } from './onboarding-db.js';

export type GuardTokenRecord = {
  id: string;
  guardUserId: string;
  expiresAt: Date;
  usedAt: Date | null;
};

@Injectable()
export class GuardTokenRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: {
    guardUserId: string;
    tokenHash: string;
    expiresAt: Date;
    createdByUserId: string;
  }): Promise<void> {
    await this.prisma.guardProvisionToken.create({ data: input });
  }

  async findByHash(
    tokenHash: string,
    client: OnboardingDb = this.prisma,
  ): Promise<GuardTokenRecord | null> {
    const row = await client.guardProvisionToken.findUnique({
      where: { tokenHash },
    });
    return row
      ? {
          id: row.id,
          guardUserId: row.guardUserId,
          expiresAt: row.expiresAt,
          usedAt: row.usedAt,
        }
      : null;
  }

  async markUsed(id: string, client: OnboardingDb): Promise<boolean> {
    const result = await client.guardProvisionToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return result.count === 1;
  }
}
