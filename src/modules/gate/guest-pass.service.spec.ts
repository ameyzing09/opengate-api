import {
  BadRequestException,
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
import { GateEntryStatus } from '../../common/enums/gate-entry-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { noopAuditProvider } from '../../test/noop-audit.provider.js';
import {
  createStubJwtGuard,
  testUserHeader,
} from '../../test/stub-jwt.guard.js';
import { GateController } from './gate.controller.js';
import { GatePassRepository } from './gate-pass.repository.js';
import { GatePassService } from './gate-pass.service.js';
import { GatePhotoService } from './gate-photo.service.js';
import { GuestPassStatus } from './gate-pass.types.js';
import { createGuestPassMemory } from './guest-pass.integration-memory.js';
import { GateRepository } from './gate.repository.js';
import { GateDecisionService } from './gate-decision.service.js';
import { GateService } from './gate.service.js';

const HOUR = 60 * 60 * 1000;
const FLAT = '11111111-1111-4111-8111-111111111111';

const PERSONAS = {
  resident: {
    id: 'resident-1',
    role: Role.RESIDENT,
    flatId: FLAT,
    displayName: 'R',
    preferredLocale: 'en',
  },
  guard: {
    id: 'guard-1',
    role: Role.GUARD,
    flatId: null,
    displayName: 'G',
    preferredLocale: 'en',
  },
} as const;

function passWindow(startInH = 0, hours = 4) {
  const from = Date.now() + startInH * HOUR;
  return {
    guestName: 'Aarav',
    validFrom: new Date(from).toISOString(),
    validUntil: new Date(from + hours * HOUR).toISOString(),
  };
}

describe('Guest pass service (unit)', () => {
  it('rejects validity window longer than 72h or validUntil <= validFrom', async () => {
    const memory = createGuestPassMemory();
    const service = new GatePassService(memory.passRepository, {
      record: vi.fn(),
    });
    const resident = PERSONAS.resident;
    await expect(
      service.create(resident, passWindow(1, 73)),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create(resident, passWindow(1, 72)),
    ).resolves.toBeDefined();
    await expect(
      service.create(resident, passWindow(1, -1)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('Guest pass API (integration)', () => {
  let app: INestApplication<App>;
  let memory: ReturnType<typeof createGuestPassMemory>;

  beforeEach(async () => {
    memory = createGuestPassMemory();
    const moduleRef = await Test.createTestingModule({
      controllers: [GateController],
      providers: [
        GateService,
        GatePassService,
        { provide: GatePhotoService, useValue: {} },
        RbacGuard,
        Reflector,
        noopAuditProvider,
        { provide: GatePassRepository, useValue: memory.passRepository },
        {
          provide: GateRepository,
          useValue: {
            verifyGuestPassTx: memory.gateRepository.verifyGuestPassTx,
          },
        },
        { provide: GateDecisionService, useValue: { decide: vi.fn() } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(createStubJwtGuard(PERSONAS))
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
    vi.setSystemTime(new Date('2026-06-01T12:00:00.000Z'));
  });

  afterEach(async () => {
    vi.useRealTimers();
    await app?.close();
  });

  it('OTP create → list → guard verify → used; then revoke/verify rejected', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/api/v1/gate/passes')
      .set(testUserHeader('resident'))
      .send(passWindow(0, 6));
    expect(created.status).toBe(201);
    const body = created.body as {
      id: string;
      otpCode: string;
      status: string;
    };
    expect(body.otpCode).toMatch(/^\d{6}$/);

    const listed = await request(server)
      .get('/api/v1/gate/passes')
      .set(testUserHeader('resident'));
    expect(listed.status).toBe(200);
    const items = listed.body as { id: string; otpCode: string }[];
    expect(items.some((p) => p.id === body.id && p.otpCode === body.otpCode)).toBe(
      true,
    );

    const verified = await request(server)
      .post('/api/v1/gate/passes/verify')
      .set(testUserHeader('guard'))
      .send({ flatId: FLAT, otpCode: body.otpCode });
    expect(verified.status).toBe(201);
    expect((verified.body as { status: string }).status).toBe(
      GateEntryStatus.APPROVED,
    );

    const afterUse = await request(server)
      .get('/api/v1/gate/passes')
      .set(testUserHeader('resident'));
    const used = (afterUse.body as { id: string; status: string }[]).find(
      (p) => p.id === body.id,
    );
    expect(used?.status).toBe(GuestPassStatus.USED);

    const revoke = await request(server)
      .delete(`/api/v1/gate/passes/${body.id}`)
      .set(testUserHeader('resident'));
    expect(revoke.status).toBe(409);

    const reVerify = await request(server)
      .post('/api/v1/gate/passes/verify')
      .set(testUserHeader('guard'))
      .send({ flatId: FLAT, otpCode: body.otpCode });
    expect(reVerify.status).toBe(404);
  });

  it('returns 400 for >72h window or inverted validity via HTTP', async () => {
    const server = app.getHttpServer();
    const tooLong = await request(server)
      .post('/api/v1/gate/passes')
      .set(testUserHeader('resident'))
      .send(passWindow(1, 73));
    expect(tooLong.status).toBe(400);

    const inverted = await request(server)
      .post('/api/v1/gate/passes')
      .set(testUserHeader('resident'))
      .send(passWindow(5, -2));
    expect(inverted.status).toBe(400);
  });
});