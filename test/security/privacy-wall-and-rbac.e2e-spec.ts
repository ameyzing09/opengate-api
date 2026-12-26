import 'reflect-metadata';
import cookie from '@fastify/cookie';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import type { FastifyInstance } from 'fastify';
import { LoggerModule } from 'nestjs-pino';
import { Writable } from 'node:stream';
import request from 'supertest';
import { App } from 'supertest/types.js';
import bcrypt from 'bcrypt';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GateEntryStatus } from '../../src/common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../src/common/enums/gate-entry-type.enum.js';
import { GlobalHttpExceptionFilter } from '../../src/common/filters/http-exception.filter.js';
import { ApiVersionInterceptor } from '../../src/common/interceptors/api-version.interceptor.js';
import { PINO_REDACT_PATHS } from '../../src/common/logging/pino-redact.config.js';
import { AuditModule } from '../../src/infrastructure/audit/audit.module.js';
import { DatabaseModule } from '../../src/infrastructure/database/database.module.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { AuthModule } from '../../src/modules/auth/auth.module.js';
import { GateModule } from '../../src/modules/gate/gate.module.js';
import {
  assertNoPiiInPayload,
  type PiiSentinels,
} from './privacy-wall.helpers.js';

const SEED_PASSWORD = 'Test@1234';
const KYC_A101 = 'kyc/private/a101/aadhar-front.pdf';
const KYC_B304 = 'kyc/private/b304/passport-scan.pdf';

describe('Phase 1 Feature 1 — privacy wall, RBAC, audit immutability (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let sentinels: PiiSentinels;
  let guardToken: string;
  let residentA101Token: string;
  let flatA101Id: string;
  let flatB304Id: string;
  let b304PendingEntryId: string;
  const logLines: string[] = [];

  beforeAll(async () => {
    const logSink = new Writable({
      write(chunk: Buffer | string, _encoding, done) {
        logLines.push(
          typeof chunk === 'string' ? chunk : chunk.toString('utf8'),
        );
        done();
      },
    });

    const moduleRef = await Test.createTestingModule({
      imports: [
        LoggerModule.forRoot({
          pinoHttp: {
            level: 'info',
            redact: {
              paths: [...PINO_REDACT_PATHS],
              censor: '[REDACTED]',
            },
            stream: logSink,
          },
        }),
        DatabaseModule,
        AuditModule,
        AuthModule,
        GateModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
      { bufferLogs: true },
    );
    const fastifyApp = app.getHttpAdapter().getInstance() as FastifyInstance;
    await fastifyApp.register(cookie);
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
    app.useGlobalInterceptors(new ApiVersionInterceptor());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    await fastifyApp.ready();

    prisma = app.get(PrismaService);
    await seedSecurityFixtures();
    sentinels = await loadPiiSentinels();

    guardToken = await login('guard@opengate.local');
    residentA101Token = await login('resident-a101@opengate.local');
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  async function seedSecurityFixtures(): Promise<void> {
    const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);
    const flatA = await prisma.flat.upsert({
      where: { wing_flatNumber: { wing: 'A', flatNumber: '101' } },
      create: { wing: 'A', flatNumber: '101' },
      update: {},
    });
    const flatB = await prisma.flat.upsert({
      where: { wing_flatNumber: { wing: 'B', flatNumber: '304' } },
      create: { wing: 'B', flatNumber: '304' },
      update: {},
    });
    flatA101Id = flatA.id;
    flatB304Id = flatB.id;

    await prisma.user.upsert({
      where: { email: 'guard@opengate.local' },
      create: {
        email: 'guard@opengate.local',
        displayName: 'Guard Seed',
        passwordHash,
        role: 'GUARD',
        preferredLocale: 'en',
      },
      update: { passwordHash },
    });

    const guard = await prisma.user.findUniqueOrThrow({
      where: { email: 'guard@opengate.local' },
    });

    await prisma.user.upsert({
      where: { email: 'resident-a101@opengate.local' },
      create: {
        email: 'resident-a101@opengate.local',
        phone: '+919111000101',
        displayName: 'Resident A-101',
        passwordHash,
        role: 'RESIDENT',
        flatId: flatA101Id,
        preferredLocale: 'en',
      },
      update: {
        phone: '+919111000101',
        flatId: flatA101Id,
        passwordHash,
      },
    });

    await prisma.user.upsert({
      where: { email: 'resident-b304@opengate.local' },
      create: {
        email: 'resident-b304@opengate.local',
        phone: '+919222000304',
        displayName: 'Resident B-304',
        passwordHash,
        role: 'RESIDENT',
        flatId: flatB304Id,
        preferredLocale: 'en',
      },
      update: {
        phone: '+919222000304',
        flatId: flatB304Id,
        passwordHash,
      },
    });

    const existingB304 = await prisma.gateEntry.findFirst({
      where: { flatId: flatB304Id, status: 'PENDING' },
    });
    if (existingB304) {
      b304PendingEntryId = existingB304.id;
      return;
    }

    const entry = await prisma.gateEntry.create({
      data: {
        clientIdempotencyKey: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        flatId: flatB304Id,
        loggedByGuardId: guard.id,
        entryType: 'VISITOR',
        status: GateEntryStatus.PENDING,
        visitorName: 'Cross-flat probe',
        note: `internal ${KYC_B304}`,
        isOfflineCaptured: false,
        clientCapturedAt: new Date(),
      },
    });
    b304PendingEntryId = entry.id;

    await prisma.gateEntry.create({
      data: {
        clientIdempotencyKey: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        flatId: flatA101Id,
        loggedByGuardId: guard.id,
        entryType: 'VISITOR',
        status: GateEntryStatus.PENDING,
        visitorName: 'Own flat visitor',
        note: `internal ${KYC_A101}`,
        isOfflineCaptured: false,
        clientCapturedAt: new Date(),
      },
    });
  }

  async function loadPiiSentinels(): Promise<PiiSentinels> {
    const users = await prisma.user.findMany({
      select: { email: true, phone: true, passwordHash: true },
    });
    return {
      phones: users.map((u) => u.phone).filter((p): p is string => Boolean(p)),
      emails: users.map((u) => u.email),
      passwordHashes: users.map((u) => u.passwordHash),
      kycPaths: [KYC_A101, KYC_B304],
    };
  }

  async function login(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: email, secret: SEED_PASSWORD });
    expect([200, 201]).toContain(res.status);
    const body = res.body as { accessToken: string };
    return body.accessToken;
  }

  function scanGuardResponse(
    label: string,
    status: number,
    body: unknown,
  ): void {
    expect(
      status,
      `${label}: expected HTTP response (got transport error)`,
    ).toBeGreaterThan(0);
    assertNoPiiInPayload(label, body, sentinels);
  }

  it('privacy wall: guard-facing endpoints leak no resident PII (incl. errors)', async () => {
    const server = app.getHttpServer();
    const auth = (token: string) => ({
      Authorization: `Bearer ${token}`,
    });

    const me = await request(server)
      .get('/api/v1/auth/me')
      .set(auth(guardToken));
    scanGuardResponse('GET /auth/me', me.status, me.body);

    const directory = await request(server)
      .get('/api/v1/gate/flats-directory')
      .set(auth(guardToken));
    scanGuardResponse('GET /gate/flats-directory', directory.status, directory.body);

    const pending = await request(server)
      .get('/api/v1/gate/entries/pending')
      .set(auth(guardToken));
    scanGuardResponse('GET /gate/entries/pending', pending.status, pending.body);

    const getEntriesRoute = await request(server)
      .get('/api/v1/gate/entries')
      .set(auth(guardToken));
    scanGuardResponse('GET /gate/entries', getEntriesRoute.status, getEntriesRoute.body);

    const createOk = await request(server)
      .post('/api/v1/gate/entries')
      .set(auth(guardToken))
      .send({
        clientIdempotencyKey: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        flatId: flatA101Id,
        entryType: GateEntryType.VISITOR,
        visitorName: 'Guard privacy scan',
        isOfflineCaptured: false,
        clientCapturedAt: new Date().toISOString(),
      });
    scanGuardResponse('POST /gate/entries', createOk.status, createOk.body);

    const createBadFlat = await request(server)
      .post('/api/v1/gate/entries')
      .set(auth(guardToken))
      .send({
        clientIdempotencyKey: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
        flatId: '00000000-0000-4000-8000-000000000000',
        entryType: GateEntryType.VISITOR,
        visitorName: 'Bad flat',
        isOfflineCaptured: false,
        clientCapturedAt: new Date().toISOString(),
      });
    scanGuardResponse(
      'POST /gate/entries (invalid flat)',
      createBadFlat.status,
      createBadFlat.body,
    );

    const verifyFail = await request(server)
      .post('/api/v1/gate/passes/verify')
      .set(auth(guardToken))
      .send({ flatId: flatB304Id, otpCode: '000000' });
    scanGuardResponse(
      'POST /gate/passes/verify (invalid OTP)',
      verifyFail.status,
      verifyFail.body,
    );
  });

  it('cross-flat IDOR: A-101 resident cannot read or decide B-304 pending entry', async () => {
    const server = app.getHttpServer();
    const before = await prisma.gateEntry.findUniqueOrThrow({
      where: { id: b304PendingEntryId },
    });

    const pending = await request(server)
      .get('/api/v1/gate/entries/pending')
      .set('Authorization', `Bearer ${residentA101Token}`)
      .expect(200);

    // ApiVersionInterceptor wraps array bodies as { data, version }.
    const ids = (pending.body as { data: { id: string }[] }).data.map(
      (e) => e.id,
    );
    expect(ids).not.toContain(b304PendingEntryId);

    const decision = await request(server)
      .patch(`/api/v1/gate/entries/${b304PendingEntryId}/decision`)
      .set('Authorization', `Bearer ${residentA101Token}`)
      .send({ status: GateEntryStatus.APPROVED });

    expect([403, 404]).toContain(decision.status);

    const after = await prisma.gateEntry.findUniqueOrThrow({
      where: { id: b304PendingEntryId },
    });
    expect(after.status).toBe(before.status);
    expect(after.decidedAt).toBeNull();
  });

  it('RBAC matrix: role and auth boundaries on gate mutations', async () => {
    const server = app.getHttpServer();
    const entryBody = {
      clientIdempotencyKey: '12121212-1212-4121-8121-121212121212',
      flatId: flatA101Id,
      entryType: GateEntryType.VISITOR,
      visitorName: 'RBAC probe',
      isOfflineCaptured: false,
      clientCapturedAt: new Date().toISOString(),
    };

    await request(server)
      .patch(`/api/v1/gate/entries/${b304PendingEntryId}/decision`)
      .set('Authorization', `Bearer ${guardToken}`)
      .send({ status: GateEntryStatus.DENIED })
      .expect(403);

    await request(server)
      .post('/api/v1/gate/entries')
      .set('Authorization', `Bearer ${residentA101Token}`)
      .send(entryBody)
      .expect(403);

    await request(server)
      .post('/api/v1/gate/entries/sync-batch')
      .set('Authorization', `Bearer ${residentA101Token}`)
      .send({ entries: [entryBody] })
      .expect(403);

    await request(server)
      .get('/api/v1/gate/flats-directory')
      .set('Authorization', `Bearer ${residentA101Token}`)
      .expect(403);

    await request(server).post('/api/v1/gate/entries').send(entryBody).expect(401);
    await request(server)
      .get('/api/v1/gate/flats-directory')
      .expect(401);
  });

  it('audit_logs rows cannot be updated or deleted (DB trigger)', async () => {
    const row = await prisma.auditLog.create({
      data: {
        action: 'SECURITY_E2E_PROBE',
        resource: 'test/security',
        metadata: { probe: true },
      },
    });

    await expect(
      prisma.$executeRaw`UPDATE audit_logs SET action = 'TAMPER' WHERE id = ${row.id}::uuid`,
    ).rejects.toThrow(/immutable/i);

    await expect(
      prisma.$executeRaw`DELETE FROM audit_logs WHERE id = ${row.id}::uuid`,
    ).rejects.toThrow(/immutable/i);
  });

  it('failed login keeps phone and password out of structured HTTP logs', async () => {
    const probePhone = '+919988776655';
    const probePassword = 'SuperSecretProbe99!';
    logLines.length = 0;

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: probePhone, secret: probePassword })
      .expect(401);

    const combined = logLines.join('\n');
    expect(combined).not.toContain(probePhone);
    expect(combined).not.toContain(probePassword);
    if (combined.includes('req.body')) {
      expect(combined).toMatch(/\[REDACTED\]/);
    }
  });
});