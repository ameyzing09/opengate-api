import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  INestApplication,
  NotFoundException,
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
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { GateEntryStatus } from '../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../common/enums/gate-entry-type.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import type { RequestWithUser } from '../../common/security/rbac.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { GateController } from './gate.controller.js';
import { GateDecisionService } from './gate-decision.service.js';
import { GatePassService } from './gate-pass.service.js';
import { GatePhotoService } from './gate-photo.service.js';
import { GateService } from './gate.service.js';
import { GateRepository } from './gate.repository.js';
import type {
  CreateGateEntryInput,
  GateEntryDomain,
  GateEntryDto,
} from './gate.types.js';

type SyncBatchBody = {
  synced: GateEntryDto[];
  alreadyExisted: GateEntryDto[];
  failed: { clientIdempotencyKey: string; reason: string }[];
};

const FLAT_ID = '11111111-1111-4111-8111-111111111111';
const INVALID_FLAT_ID = '22222222-2222-4222-8222-222222222222';
const GUARD = {
  id: 'guard-1',
  role: Role.GUARD,
  flatId: null,
  displayName: 'G',
  preferredLocale: 'en',
};

class StubJwtGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    req.user = GUARD;
    return true;
  }
}

function domainFromInput(input: CreateGateEntryInput, id: string): GateEntryDomain {
  return {
    id,
    clientIdempotencyKey: input.clientIdempotencyKey,
    flatId: input.flatId,
    wing: 'A',
    flatNumber: '101',
    loggedByGuardId: input.loggedByGuardId,
    decidedByResidentId: null,
    entryType: input.entryType,
    status: GateEntryStatus.PENDING,
    visitorName: input.visitorName ?? null,
    deliveryPartner: null,
    vehicleNumber: null,
    note: null,
    photoObjectKey: null,
    isOfflineCaptured: input.isOfflineCaptured,
    clientCapturedAt: input.clientCapturedAt,
    decidedAt: null,
    createdAt: new Date('2025-01-01T00:00:00.000Z'),
  };
}

function createInMemoryGateRepository() {
  const byKey = new Map<string, GateEntryDomain>();
  let seq = 0;
  type Pass = {
    flatId: string;
    otpCode: string;
    guestName: string;
    usedAt: Date | null;
    validFrom: Date;
    validUntil: Date;
  };
  const passes: Pass[] = [];

  const repo: Partial<GateRepository> = {
    findEntryByIdempotencyKey: (key) => Promise.resolve(byKey.get(key) ?? null),
    createEntry: (input) => {
      if (input.flatId === INVALID_FLAT_ID) {
        return Promise.reject(new Error('FK_CONSTRAINT_FLAT'));
      }
      const saved = domainFromInput(input, `entry-${++seq}`);
      byKey.set(input.clientIdempotencyKey, saved);
      return Promise.resolve(saved);
    },
    verifyGuestPassTx: ({ flatId, otpCode, guardId, now }) => {
      const pass = passes.find(
        (p) =>
          p.flatId === flatId &&
          p.otpCode === otpCode &&
          p.usedAt === null &&
          p.validFrom <= now &&
          p.validUntil >= now,
      );
      if (!pass) {
        return Promise.resolve(null);
      }
      pass.usedAt = now;
      const input: CreateGateEntryInput = {
        clientIdempotencyKey: `pass-${otpCode}`,
        flatId,
        loggedByGuardId: guardId,
        entryType: GateEntryType.VISITOR,
        visitorName: pass.guestName,
        isOfflineCaptured: false,
        clientCapturedAt: now,
      };
      const entry = {
        ...domainFromInput(input, `verified-${++seq}`),
        status: GateEntryStatus.APPROVED,
        decidedAt: now,
      };
      byKey.set(entry.clientIdempotencyKey, entry);
      return Promise.resolve(entry);
    },
  };

  return {
    repo: repo as GateRepository,
    seedPass(pass: Pass) {
      passes.push(pass);
    },
    findByKey: (key: string) => byKey.get(key),
  };
}

function entryBody(key: string, flatId = FLAT_ID) {
  return {
    clientIdempotencyKey: key,
    flatId,
    entryType: GateEntryType.VISITOR,
    visitorName: 'Visitor',
    isOfflineCaptured: false,
    clientCapturedAt: '2025-06-01T10:00:00.000Z',
  };
}

describe('GateService', () => {
  const gateDecisionService = {} as unknown as GateDecisionService;

  it('denies pending list for chairman role', async () => {
    const gateRepository = {} as unknown as GateRepository;
    const service = new GateService(gateRepository, gateDecisionService);
    await expect(
      service.listPending({
        id: 'u1',
        role: Role.CHAIRMAN,
        flatId: null,
        displayName: 'C',
        preferredLocale: 'en',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('delegates decide to GateDecisionService', async () => {
    const decide = vi.fn().mockRejectedValue(new ForbiddenException());
    const gateRepository = {} as unknown as GateRepository;
    const decisionService = { decide } as unknown as GateDecisionService;
    const service = new GateService(gateRepository, decisionService);
    await expect(
      service.decide(
        {
          id: 'r1',
          role: Role.RESIDENT,
          flatId: 'flat-mine',
          displayName: 'R',
          preferredLocale: 'en',
        },
        'e1',
        { status: GateEntryStatus.APPROVED },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(decide).toHaveBeenCalled();
  });

  it('returns existing entry when clientIdempotencyKey repeats', async () => {
    const memory = createInMemoryGateRepository();
    const service = new GateService(memory.repo, gateDecisionService);
    const dto = entryBody('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const first = await service.createEntry(GUARD, dto);
    const second = await service.createEntry(GUARD, dto);
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.entry.id).toBe(first.entry.id);
    expect(memory.findByKey(dto.clientIdempotencyKey)?.id).toBe(first.entry.id);
  });

  it('verifyGuestPass throws NotFoundException when OTP is invalid', async () => {
    const memory = createInMemoryGateRepository();
    const service = new GateService(memory.repo, gateDecisionService);
    await expect(
      service.verifyGuestPass(GUARD, { flatId: FLAT_ID, otpCode: '000000' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('Gate API (integration)', () => {
  let app: INestApplication<App>;
  let memory: ReturnType<typeof createInMemoryGateRepository>;

  beforeEach(async () => {
    memory = createInMemoryGateRepository();
    const moduleRef = await Test.createTestingModule({
      controllers: [GateController],
      providers: [
        GateService,
        RbacGuard,
        Reflector,
        { provide: GateRepository, useValue: memory.repo },
        { provide: GateDecisionService, useValue: { decide: vi.fn() } },
        { provide: GatePassService, useValue: {} },
        { provide: GatePhotoService, useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(StubJwtGuard)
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
    const fastify = app.getHttpAdapter().getInstance() as FastifyInstance;
    await fastify.ready();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('POST /entries deduplicates clientIdempotencyKey with HTTP 200', async () => {
    const key = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const body = entryBody(key);
    const server = app.getHttpServer();
    const first = await request(server).post('/api/v1/gate/entries').send(body);
    const second = await request(server).post('/api/v1/gate/entries').send(body);
    const firstBody = first.body as GateEntryDto;
    const secondBody = second.body as GateEntryDto;
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(secondBody.id).toBe(firstBody.id);
    expect(secondBody.clientIdempotencyKey).toBe(key);
  });

  it('POST /entries/sync-batch partitions synced, alreadyExisted, and failed', async () => {
    const existingKey = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const newKey = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const dupKey = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    await request(app.getHttpServer())
      .post('/api/v1/gate/entries')
      .send(entryBody(dupKey));

    const batch = await request(app.getHttpServer())
      .post('/api/v1/gate/entries/sync-batch')
      .send({
        entries: [
          entryBody(newKey),
          entryBody(dupKey),
          entryBody(existingKey, INVALID_FLAT_ID),
        ],
      });

    const batchBody = batch.body as SyncBatchBody;
    expect(batch.status).toBe(200);
    expect(batchBody.synced).toHaveLength(1);
    expect(batchBody.synced[0]?.clientIdempotencyKey).toBe(newKey);
    expect(batchBody.alreadyExisted).toHaveLength(1);
    expect(batchBody.alreadyExisted[0]?.clientIdempotencyKey).toBe(dupKey);
    expect(batchBody.failed).toEqual([
      { clientIdempotencyKey: existingKey, reason: 'SYNC_REJECTED' },
    ]);
  });

  it('POST /passes/verify approves entry or rejects invalid OTP', async () => {
    const now = new Date('2025-06-01T12:00:00.000Z');
    vi.setSystemTime(now);
    memory.seedPass({
      flatId: FLAT_ID,
      otpCode: '482913',
      guestName: 'Guest',
      usedAt: null,
      validFrom: new Date('2025-06-01T00:00:00.000Z'),
      validUntil: new Date('2025-06-01T23:59:59.000Z'),
    });
    memory.seedPass({
      flatId: FLAT_ID,
      otpCode: '111111',
      guestName: 'Expired',
      usedAt: null,
      validFrom: new Date('2025-01-01T00:00:00.000Z'),
      validUntil: new Date('2025-01-01T23:59:59.000Z'),
    });

    const server = app.getHttpServer();
    const ok = await request(server)
      .post('/api/v1/gate/passes/verify')
      .send({ flatId: FLAT_ID, otpCode: '482913' });
    const okBody = ok.body as GateEntryDto;
    expect(ok.status).toBe(201);
    expect(okBody.status).toBe(GateEntryStatus.APPROVED);

    const reuse = await request(server)
      .post('/api/v1/gate/passes/verify')
      .send({ flatId: FLAT_ID, otpCode: '482913' });
    expect(reuse.status).toBe(404);

    const expired = await request(server)
      .post('/api/v1/gate/passes/verify')
      .send({ flatId: FLAT_ID, otpCode: '111111' });
    expect(expired.status).toBe(404);

    vi.useRealTimers();
  });
});