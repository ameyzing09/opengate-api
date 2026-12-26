import { Injectable } from '@nestjs/common';
import { skipFor } from '../../common/pagination/paginated.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  CreatePollInput,
  CreateVoteInput,
  PollRecord,
} from './polls.types.js';

const WITH_OPTIONS = {
  options: {
    orderBy: { sortOrder: 'asc' as const },
    select: { id: true, label: true, sortOrder: true },
  },
};

@Injectable()
export class PollsRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: CreatePollInput): Promise<PollRecord> {
    return this.prisma.poll.create({
      data: {
        question: input.question,
        description: input.description,
        closesAt: input.closesAt,
        createdByUserId: input.createdByUserId,
        options: {
          create: input.optionLabels.map((label, sortOrder) => ({
            label,
            sortOrder,
          })),
        },
      },
      include: WITH_OPTIONS,
    });
  }

  async listPage(
    page: number,
    limit: number,
  ): Promise<{ rows: PollRecord[]; total: number }> {
    const [rows, total] = await Promise.all([
      this.prisma.poll.findMany({
        include: WITH_OPTIONS,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: skipFor(page, limit),
        take: limit,
      }),
      this.prisma.poll.count(),
    ]);
    return { rows, total };
  }

  async findById(id: string): Promise<PollRecord | null> {
    return this.prisma.poll.findUnique({
      where: { id },
      include: WITH_OPTIONS,
    });
  }

  /** Aggregated per option; never selects who voted. */
  async voteCounts(pollIds: string[]): Promise<Map<string, number>> {
    const groups = await this.prisma.pollVote.groupBy({
      by: ['optionId'],
      where: { pollId: { in: pollIds } },
      _count: { _all: true },
    });
    return new Map(groups.map((g) => [g.optionId, g._count._all]));
  }

  async flatVotes(
    flatId: string,
    pollIds: string[],
  ): Promise<Map<string, string>> {
    const votes = await this.prisma.pollVote.findMany({
      where: { flatId, pollId: { in: pollIds } },
      select: { pollId: true, optionId: true },
    });
    return new Map(votes.map((v) => [v.pollId, v.optionId]));
  }

  /** Throws Prisma P2002 on the (pollId, flatId) unique constraint. */
  async createVote(input: CreateVoteInput): Promise<void> {
    await this.prisma.pollVote.create({ data: input });
  }
}
