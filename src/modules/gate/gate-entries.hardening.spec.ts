import { Prisma } from '@prisma/client';
import {
  CanActivate,
  ExecutionContext,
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
import { GateEntryType } from '../../common/enums/gate-entry-type.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { GlobalHttpExceptionFilter } from '../../common/filters/http-exception.filter.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import type { RequestWithUser } from '../../common/security/rbac.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { GateController } from './gate.controller.js';
import { GateDecisionService } from './gate-decision.service.js';
import { GatePassService } from './gate-pass.service.js';
import { GatePhotoService } from './gate-photo.service.js';
import { GateRepository } from './gate.repository.js';
import { GateService } from './gate.service.js';

const UNKNOWN_FLAT = '22222222-2222-4222-8222-222222222222';

class StubJwtGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    req.user = {
      id: 'guard-1',
      role: Role.GUARD,
      flatId: null,
      displayName: 'G',
      preferredLocale: 'en',
    };
    return true;
  }
}

describe('Gate entry hardening', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const repo: Partial<GateRepository> = {
      findEntryByIdempotencyKey: () => Promise.resolve(null),
      createEntry: (input) => {
        if (input.flatId === UNKNOWN_FLAT) {
          return Promise.reject(
            new Prisma.PrismaClientKnownRequestError('fk', {
              code: 'P2003',
              clientVersion: 'test',
              meta: { constraint: 'gate_entries_flat_id_fkey' },
            }),
          );
        }
        return Promise.reject(new Error('unexpected flat in test'));
      },
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [GateController],
      providers: [
        GateService,
        RbacGuard,
        Reflector,
        { provide: GateRepository, useValue: repo },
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
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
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

  it('POST /entries maps unknown flatId to 400 INVALID_FLAT (never 500)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/gate/entries')
      .send({
        clientIdempotencyKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        flatId: UNKNOWN_FLAT,
        entryType: GateEntryType.VISITOR,
        visitorName: 'Visitor',
        isOfflineCaptured: false,
        clientCapturedAt: '2025-06-01T10:00:00.000Z',
      });

    expect(res.status).toBe(400);
    expect(res.status).not.toBe(500);
    expect(res.body).toMatchObject({ code: 'INVALID_FLAT' });
  });
});