import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { Paginated } from '../../common/pagination/paginated.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { CastVoteDto } from './dto/cast-vote.dto.js';
import { CreatePollDto } from './dto/create-poll.dto.js';
import { PollRoleMapper } from './mappers/poll-role.mapper.js';
import { PollsRepository } from './polls.repository.js';
import type { PollDomain, PollDto, PollRecord } from './polls.types.js';

@Injectable()
export class PollsService {
  private readonly mapper = new PollRoleMapper();

  constructor(
    private readonly pollsRepository: PollsRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async create(user: AuthenticatedUser, dto: CreatePollDto): Promise<PollDto> {
    if (user.role !== Role.CHAIRMAN && user.role !== Role.SECRETARY) {
      throw new ForbiddenException('Only committee may create polls');
    }
    const closesAt = new Date(dto.closesAt);
    this.assertValid(dto.options, closesAt);
    const record = await this.pollsRepository.create({
      question: dto.question,
      description: dto.description ? dto.description : null,
      closesAt,
      createdByUserId: user.id,
      optionLabels: dto.options,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'POLL_CREATED',
      resource: `polls/${record.id}`,
      metadata: { pollId: record.id, optionCount: record.options.length },
    });
    return this.mapper.mapForRole(
      user.role,
      await this.enrichOne(user, record),
    );
  }

  async list(
    user: AuthenticatedUser,
    page: number,
    limit: number,
  ): Promise<Paginated<PollDto>> {
    const { rows, total } = await this.pollsRepository.listPage(page, limit);
    const domains = await this.enrich(user, rows);
    return {
      items: this.mapper.mapList(user.role, domains),
      page,
      limit,
      total,
    };
  }

  async vote(
    user: AuthenticatedUser,
    pollId: string,
    dto: CastVoteDto,
  ): Promise<PollDto> {
    if (user.role !== Role.RESIDENT || !user.flatId) {
      throw new ForbiddenException('Only residents with a flat may vote');
    }
    const poll = await this.pollsRepository.findById(pollId);
    if (!poll) {
      throw new NotFoundException('Poll not found');
    }
    if (poll.closesAt <= new Date()) {
      throw new BadRequestException('Poll is closed');
    }
    if (!poll.options.some((option) => option.id === dto.optionId)) {
      throw new BadRequestException('Option does not belong to this poll');
    }
    await this.castVote(user, user.flatId, pollId, dto.optionId);
    // Secret ballot: audit poll + flat only, never the chosen option.
    await this.audit.record({
      actorId: user.id,
      action: 'POLL_VOTED',
      resource: `polls/${pollId}`,
      metadata: { pollId, flatId: user.flatId },
    });
    return this.mapper.mapForRole(user.role, await this.enrichOne(user, poll));
  }

  private async castVote(
    user: AuthenticatedUser,
    flatId: string,
    pollId: string,
    optionId: string,
  ): Promise<void> {
    try {
      await this.pollsRepository.createVote({
        pollId,
        optionId,
        flatId,
        votedByUserId: user.id,
      });
    } catch (error) {
      // DB invariant: UNIQUE (poll_id, flat_id) decides concurrent races.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Your flat has already voted in this poll');
      }
      throw error;
    }
  }

  private assertValid(options: string[], closesAt: Date): void {
    if (closesAt <= new Date()) {
      throw new BadRequestException('closesAt must be in the future');
    }
    const distinct = new Set(options.map((label) => label.toLowerCase()));
    if (distinct.size !== options.length) {
      throw new BadRequestException('Poll options must be unique');
    }
  }

  private async enrichOne(
    user: AuthenticatedUser,
    record: PollRecord,
  ): Promise<PollDomain> {
    const [domain] = await this.enrich(user, [record]);
    if (!domain) {
      throw new NotFoundException('Poll not found');
    }
    return domain;
  }

  private async enrich(
    user: AuthenticatedUser,
    records: PollRecord[],
  ): Promise<PollDomain[]> {
    const ids = records.map((record) => record.id);
    const [counts, myVotes] = await Promise.all([
      this.pollsRepository.voteCounts(ids),
      user.flatId
        ? this.pollsRepository.flatVotes(user.flatId, ids)
        : Promise.resolve(new Map<string, string>()),
    ]);
    const now = new Date();
    return records.map((record) => {
      const options = record.options.map((option) => ({
        ...option,
        voteCount: counts.get(option.id) ?? 0,
      }));
      return {
        ...record,
        options,
        totalVotes: options.reduce((sum, option) => sum + option.voteCount, 0),
        isClosed: record.closesAt <= now,
        myFlatVotedOptionId: myVotes.get(record.id) ?? null,
      };
    });
  }
}
