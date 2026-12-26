import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '../../common/enums/role.enum.js';
import type { IAuditLogger } from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import type { CreatePollDto } from './dto/create-poll.dto.js';
import { PollsService } from './polls.service.js';
import type { PollRecord } from './polls.types.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { noopAuditProvider } from '../../test/noop-audit.provider.js';
import {
  createStubJwtGuard,
  testUserHeader,
} from '../../test/stub-jwt.guard.js';
import { PollsController } from './polls.controller.js';
import { PollsRepository } from './polls.repository.js';
import { createPollsMemory } from './polls.integration-memory.js';

const POLL_FLAT = 'flat-a';
const POLL_PERSONAS = {
  chairman: {
    id: 'chair-1',
    role: Role.CHAIRMAN,
    flatId: null,
    displayName: 'C',
    preferredLocale: 'en',
  },
  residentA: {
    id: 'res-a',
    role: Role.RESIDENT,
    flatId: POLL_FLAT,
    displayName: 'RA',
    preferredLocale: 'en',
  },
  residentB: {
    id: 'res-b',
    role: Role.RESIDENT,
    flatId: POLL_FLAT,
    displayName: 'RB',
    preferredLocale: 'en',
  },
} as const;

const DAY = 24 * 60 * 60 * 1000;

function user(role: Role, flatId: string | null = 'flat-1'): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

function poll(closesInMs = DAY): PollRecord {
  return {
    id: 'p1',
    question: 'Q?',
    description: null,
    closesAt: new Date(Date.now() + closesInMs),
    createdAt: new Date(),
    options: [
      { id: 'o1', label: 'Yes', sortOrder: 0 },
      { id: 'o2', label: 'No', sortOrder: 1 },
    ],
  };
}

function createDto(over: Partial<CreatePollDto> = {}): CreatePollDto {
  return {
    question: 'Q?',
    options: ['Yes', 'No'],
    closesAt: new Date(Date.now() + DAY).toISOString(),
    ...over,
  };
}

function setup(repo: Partial<PollsRepository> = {}) {
  const base = {
    create: vi.fn().mockResolvedValue(poll()),
    findById: vi.fn().mockResolvedValue(poll()),
    listPage: vi.fn().mockResolvedValue({ rows: [poll(-DAY)], total: 1 }),
    voteCounts: vi.fn().mockResolvedValue(
      new Map([
        ['o1', 3],
        ['o2', 1],
      ]),
    ),
    flatVotes: vi.fn().mockResolvedValue(new Map([['p1', 'o2']])),
    createVote: vi.fn().mockResolvedValue(undefined),
    ...repo,
  };
  const record = vi.fn().mockResolvedValue(undefined);
  const audit: IAuditLogger = { record };
  const service = new PollsService(base as unknown as PollsRepository, audit);
  return { service, base, record };
}

describe('PollsService.create', () => {
  it('creates a poll and audits POLL_CREATED', async () => {
    const { service, record } = setup();
    const result = await service.create(user(Role.CHAIRMAN), createDto());
    expect(result.options).toHaveLength(2);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'POLL_CREATED' }),
    );
  });

  it('rejects past closesAt and duplicate options with 400', async () => {
    const { service } = setup();
    const chair = user(Role.SECRETARY);
    await expect(
      service.create(
        chair,
        createDto({ closesAt: new Date(Date.now() - 1000).toISOString() }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create(chair, createDto({ options: ['Yes', 'yes'] })),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([Role.RESIDENT, Role.GUARD, Role.TREASURER])(
    '403 for %s',
    async (role) => {
      const { service } = setup();
      await expect(
        service.create(user(role), createDto()),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );
});

describe('PollsService.list', () => {
  it('returns tallies, isClosed and the caller flat ballot — never voter identity', async () => {
    const { service } = setup();
    const page = await service.list(user(Role.RESIDENT), 1, 20);
    const item = page.items[0];
    expect(item.isClosed).toBe(true);
    expect(item.totalVotes).toBe(4);
    expect(item.myFlatVotedOptionId).toBe('o2');
    expect(item.options.map((o) => o.voteCount)).toEqual([3, 1]);
    expect(JSON.stringify(page)).not.toMatch(/votedBy|userId|u1/);
  });
});

describe('PollsService.vote', () => {
  it('records the vote, audits poll + flat only (no option choice)', async () => {
    const { service, base, record } = setup();
    await service.vote(user(Role.RESIDENT), 'p1', { optionId: 'o1' });
    expect(base.createVote).toHaveBeenCalledWith({
      pollId: 'p1',
      optionId: 'o1',
      flatId: 'flat-1',
      votedByUserId: 'u1',
    });
    const entry = record.mock.calls[0]?.[0] as {
      action: string;
      metadata: unknown;
    };
    expect(entry.action).toBe('POLL_VOTED');
    expect(entry.metadata).toEqual({ pollId: 'p1', flatId: 'flat-1' });
    expect(JSON.stringify(entry)).not.toContain('o1');
  });

  it('maps the (pollId, flatId) unique violation to 409', async () => {
    const dup = new Prisma.PrismaClientKnownRequestError('dup', {
      code: 'P2002',
      clientVersion: 'test',
    });
    const { service, record } = setup({
      createVote: vi.fn().mockRejectedValue(dup),
    });
    await expect(
      service.vote(user(Role.RESIDENT), 'p1', { optionId: 'o1' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(record).not.toHaveBeenCalled();
  });

  it('rejects a closed poll with 400', async () => {
    const { service, base } = setup({
      findById: vi.fn().mockResolvedValue(poll(-1000)),
    });
    await expect(
      service.vote(user(Role.RESIDENT), 'p1', { optionId: 'o1' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(base.createVote).not.toHaveBeenCalled();
  });

  it('rejects an option from another poll with 400 and unknown poll with 404', async () => {
    const { service } = setup();
    await expect(
      service.vote(user(Role.RESIDENT), 'p1', { optionId: 'foreign' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    const missing = setup({ findById: vi.fn().mockResolvedValue(null) });
    await expect(
      missing.service.vote(user(Role.RESIDENT), 'x', { optionId: 'o1' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('403 for non-residents and residents without a flat', async () => {
    const { service } = setup();
    await expect(
      service.vote(user(Role.CHAIRMAN), 'p1', { optionId: 'o1' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.vote(user(Role.RESIDENT, null), 'p1', { optionId: 'o1' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('Polls API (integration)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const memory = createPollsMemory();
    const moduleRef = await Test.createTestingModule({
      controllers: [PollsController],
      providers: [
        PollsService,
        RbacGuard,
        Reflector,
        noopAuditProvider,
        { provide: PollsRepository, useValue: memory },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(createStubJwtGuard(POLL_PERSONAS))
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    await (app.getHttpAdapter().getInstance() as FastifyInstance).ready();
  });

  afterEach(async () => {
    await app?.close();
  });

  it('active vote updates tallies; duplicate flat → 409; closed poll → 400', async () => {
    const server = app.getHttpServer();
    const closesAt = new Date(Date.now() + DAY).toISOString();
    const created = await request(server)
      .post('/api/v1/polls')
      .set(testUserHeader('chairman'))
      .send({ question: 'Pool?', options: ['Yes', 'No'], closesAt });
    const poll = created.body as { id: string; options: { id: string }[] };
    const yesId = poll.options[0]?.id;
    expect(yesId).toBeDefined();

    const voted = await request(server)
      .post(`/api/v1/polls/${poll.id}/vote`)
      .set(testUserHeader('residentA'))
      .send({ optionId: yesId });
    expect(voted.status).toBe(201);
    const ballot = voted.body as {
      totalVotes: number;
      myFlatVotedOptionId: string;
      options: { id: string; voteCount: number }[];
    };
    expect(ballot.myFlatVotedOptionId).toBe(yesId);
    expect(ballot.totalVotes).toBe(1);
    expect(ballot.options.find((o) => o.id === yesId)?.voteCount).toBe(1);

    const clash = await request(server)
      .post(`/api/v1/polls/${poll.id}/vote`)
      .set(testUserHeader('residentB'))
      .send({ optionId: poll.options[1]?.id });
    expect(clash.status).toBe(409);

    const closedPoll = await request(server)
      .post('/api/v1/polls')
      .set(testUserHeader('chairman'))
      .send({
        question: 'Later',
        options: ['A', 'B'],
        closesAt: new Date(Date.now() + 2 * DAY).toISOString(),
      });
    const closedBody = closedPoll.body as {
      id: string;
      options: { id: string }[];
    };
    const closedId = closedBody.id;
    const closedOpt = closedBody.options[0]?.id;
    expect(closedOpt).toBeDefined();
    vi.setSystemTime(new Date(Date.now() + 3 * DAY));
    const late = await request(server)
      .post(`/api/v1/polls/${closedId}/vote`)
      .set(testUserHeader('residentA'))
      .send({ optionId: closedOpt });
    expect(late.status).toBe(400);
    vi.useRealTimers();
  });
});
