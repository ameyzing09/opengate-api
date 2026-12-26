import { Injectable } from '@nestjs/common';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  CreateGuestPassInput,
  GuestPassDomain,
} from './gate-pass.types.js';

const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const LIST_LIMIT = 50;

@Injectable()
export class GatePassRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: CreateGuestPassInput): Promise<GuestPassDomain> {
    return this.prisma.guestPass.create({ data: input });
  }

  async listForFlat(flatId: string, now: Date): Promise<GuestPassDomain[]> {
    const since = new Date(now.getTime() - RECENT_WINDOW_MS);
    return this.prisma.guestPass.findMany({
      where: {
        flatId,
        OR: [{ validUntil: { gte: now } }, { createdAt: { gte: since } }],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: LIST_LIMIT,
    });
  }

  async findByIdForFlat(
    id: string,
    flatId: string,
  ): Promise<GuestPassDomain | null> {
    return this.prisma.guestPass.findFirst({ where: { id, flatId } });
  }

  /** Atomic: only an unused, unrevoked pass of this flat can be revoked. */
  async revokeUnused(
    id: string,
    flatId: string,
    now: Date,
  ): Promise<GuestPassDomain | null> {
    const result = await this.prisma.guestPass.updateMany({
      where: { id, flatId, usedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
    return result.count === 0 ? null : this.findByIdForFlat(id, flatId);
  }
}
