import {
  BadRequestException,
  ForbiddenException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { RequestMethod } from '@nestjs/common/enums/request-method.enum.js';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants.js';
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
import { ROLES_KEY } from '../../common/security/roles.decorator.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import {
  createStubJwtGuard,
  testUserHeader,
} from '../../test/stub-jwt.guard.js';
import { AuditLogsController } from './audit-logs.controller.js';
import { AuditLogsRepository } from './audit-logs.repository.js';
import { AuditLogsService } from './audit-logs.service.js';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto.js';
import { redactMetadata } from './mappers/redact-metadata.util.js';
import {
  createAuditMemory,
  sampleAuditRows,
} from './audit.integration-memory.js';

function user(role: Role): AuthenticatedUser {
  return {
    id: 'u1',
    role,
    flatId: null,
    displayName: 'U',
    preferredLocale: 'en',
  };
}

function query(
  over: Partial<ListAuditLogsQueryDto> = {},
): ListAuditLogsQueryDto {
  return Object.assign(new ListAuditLogsQueryDto(), over);
}

function setup() {
  const repo = {
    listPage: vi.fn().mockResolvedValue({
      rows: [
        {
          id: 'a1',
          actorId: 'u2',
          action: 'NOTICE_CREATED',
          resource: 'notices/n1',
          metadata: {
            noticeId: 'n1',
            phone: '+919999999999',
            note: 'mail a@b.com',
          },
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
        },
      ],
      total: 1,
    }),
    rolesForActors: vi
      .fn()
      .mockResolvedValue(new Map([['u2', Role.SECRETARY]])),
    userIdsWithRole: vi.fn().mockResolvedValue(['u2']),
  };
  return {
    repo,
    service: new AuditLogsService(repo as unknown as AuditLogsRepository),
  };
}

describe('AuditLogsService', () => {
  it('returns redacted, role-annotated logs to the Chairman', async () => {
    const { service } = setup();
    const page = await service.list(user(Role.CHAIRMAN), query());
    expect(page.items[0]).toMatchObject({
      actorRole: Role.SECRETARY,
      action: 'NOTICE_CREATED',
      metadata: {
        noticeId: 'n1',
        phone: '[REDACTED]',
        note: 'mail [REDACTED]',
      },
    });
  });

  it.each([Role.SECRETARY, Role.TREASURER, Role.RESIDENT, Role.GUARD])(
    '403 for %s',
    async (role) => {
      const { service, repo } = setup();
      await expect(service.list(user(role), query())).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(repo.listPage).not.toHaveBeenCalled();
    },
  );

  it('applies action / actorRole / date filters and validates the range', async () => {
    const { service, repo } = setup();
    await service.list(
      user(Role.CHAIRMAN),
      query({
        action: 'POLL_VOTED',
        actorRole: Role.RESIDENT,
        from: '2026-01-01T00:00:00.000Z',
        to: '2026-02-01T00:00:00.000Z',
      }),
    );
    expect(repo.listPage).toHaveBeenCalledWith(
      {
        action: 'POLL_VOTED',
        actorIds: ['u2'],
        from: new Date('2026-01-01T00:00:00.000Z'),
        to: new Date('2026-02-01T00:00:00.000Z'),
      },
      1,
      20,
    );
    await expect(
      service.list(
        user(Role.CHAIRMAN),
        query({
          from: '2026-03-01T00:00:00.000Z',
          to: '2026-01-01T00:00:00.000Z',
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('Audit API (integration)', () => {
  let app: INestApplication<App>;
  const personas = {
    chairman: {
      id: 'u-chair',
      role: Role.CHAIRMAN,
      flatId: null,
      displayName: 'C',
      preferredLocale: 'en',
    },
    secretary: {
      id: 'u-sec',
      role: Role.SECRETARY,
      flatId: null,
      displayName: 'S',
      preferredLocale: 'en',
    },
  } as const;

  beforeEach(async () => {
    const memory = createAuditMemory();
    memory.seed(sampleAuditRows());
    const moduleRef = await Test.createTestingModule({
      controllers: [AuditLogsController],
      providers: [
        AuditLogsService,
        RbacGuard,
        Reflector,
        { provide: AuditLogsRepository, useValue: memory.repository },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(createStubJwtGuard(personas))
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

  it('Chairman lists filtered, paginated logs (newest first); endpoint is read-only', async () => {
    const server = app.getHttpServer();
    const res = await request(server)
      .get(
        '/api/v1/audit-logs?action=NOTICE_CREATED&actorRole=SECRETARY&page=1&limit=10',
      )
      .set(testUserHeader('chairman'));
    expect(res.status).toBe(200);
    const body = res.body as {
      items: { id: string; action: string; actorRole: Role }[];
      total: number;
      page: number;
      limit: number;
    };
    expect(body.page).toBe(1);
    expect(body.limit).toBe(10);
    expect(body.total).toBe(1);
    expect(body.items.map((i) => i.id)).toEqual(['a-new']);
    expect(body.items[0]?.actorRole).toBe(Role.SECRETARY);

    const page2 = await request(server)
      .get('/api/v1/audit-logs?page=2&limit=1')
      .set(testUserHeader('chairman'));
    const ordered = (page2.body as { items: { id: string }[] }).items;
    expect(ordered[0]?.id).toBe('a-mid');

    expect(
      (await request(server).post('/api/v1/audit-logs').set(testUserHeader('chairman')))
        .status,
    ).toBe(404);
    expect(
      (
        await request(server)
          .get('/api/v1/audit-logs')
          .set(testUserHeader('secretary'))
      ).status,
    ).toBe(403);
  });
});

describe('AuditLogsController', () => {
  const reflector = new Reflector();

  it('is Chairman-only and exposes only GET routes', () => {
    expect(reflector.get<Role[]>(ROLES_KEY, AuditLogsController)).toEqual([
      Role.CHAIRMAN,
    ]);
    const proto = AuditLogsController.prototype;
    const methods = Object.getOwnPropertyNames(proto)
      .filter((name) => name !== 'constructor')
      .map(
        (name) =>
          Reflect.getMetadata(
            METHOD_METADATA,
            Object.getOwnPropertyDescriptor(proto, name)?.value as object,
          ) as number,
      );
    expect(methods).toEqual([RequestMethod.GET]);
    expect(Reflect.getMetadata(PATH_METADATA, AuditLogsController)).toBe(
      'api/v1/audit-logs',
    );
  });
});

describe('redactMetadata', () => {
  it('redacts sensitive keys and PII-looking values recursively', () => {
    expect(
      redactMetadata({
        kycPath: 'kyc/a.pdf',
        nested: { token: 'abc', list: ['x@y.io', 'fine'] },
        passId: 'p1',
      }),
    ).toEqual({
      kycPath: '[REDACTED]',
      nested: { token: '[REDACTED]', list: ['[REDACTED]', 'fine'] },
      passId: 'p1',
    });
    expect(redactMetadata(null)).toBeNull();
  });
});