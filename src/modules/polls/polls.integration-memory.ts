/* eslint-disable @typescript-eslint/require-await -- in-memory test double */
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type { PollsRepository } from './polls.repository.js';
import type {
  CreatePollInput,
  CreateVoteInput,
  PollRecord,
} from './polls.types.js';

export function createPollsMemory(): PollsRepository {
  const polls: PollRecord[] = [];
  const votes: CreateVoteInput[] = [];

  return {
    async create(input: CreatePollInput): Promise<PollRecord> {
      const options = input.optionLabels.map((label, sortOrder) => ({
        id: randomUUID(),
        label,
        sortOrder,
      }));
      const row: PollRecord = {
        id: randomUUID(),
        question: input.question,
        description: input.description ?? null,
        closesAt: input.closesAt,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        options,
      };
      polls.push(row);
      return row;
    },
    async listPage(page: number, limit: number) {
      const start = (page - 1) * limit;
      const rows = polls.slice(start, start + limit);
      return { rows, total: polls.length };
    },
    async findById(id: string) {
      return polls.find((p) => p.id === id) ?? null;
    },
    async voteCounts(pollIds: string[]) {
      const counts = new Map<string, number>();
      for (const vote of votes) {
        if (!pollIds.includes(vote.pollId)) {
          continue;
        }
        counts.set(vote.optionId, (counts.get(vote.optionId) ?? 0) + 1);
      }
      return counts;
    },
    async flatVotes(flatId: string, pollIds: string[]) {
      const map = new Map<string, string>();
      for (const vote of votes) {
        if (vote.flatId === flatId && pollIds.includes(vote.pollId)) {
          map.set(vote.pollId, vote.optionId);
        }
      }
      return map;
    },
    async createVote(input: CreateVoteInput) {
      const dup = votes.some(
        (v) => v.pollId === input.pollId && v.flatId === input.flatId,
      );
      if (dup) {
        throw new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'test',
        });
      }
      votes.push(input);
    },
  } as unknown as PollsRepository;
}