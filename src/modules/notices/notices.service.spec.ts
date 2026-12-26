import {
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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NoticeCategory } from '../../common/enums/notice-category.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { IAuditLogger } from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import type { CreateNoticeDto } from './dto/create-notice.dto.js';
import { NoticesService } from './notices.service.js';
import type { NoticeRecord } from './notices.types.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { noopAuditProvider } from '../../test/noop-audit.provider.js';
import {
  createStubJwtGuard,
  testUserHeader,
} from '../../test/stub-jwt.guard.js';
import { NoticesController } from './notices.controller.js';
import { NoticesRepository } from './notices.repository.js';
import {
  createNoticesMemory,
  emergencyDto,
} from './notices.integration-memory.js';

const FLAT = 'flat-resident';
const NOTICE_PERSONAS = {
  secretary: {
    id: 'sec-1',
    role: Role.SECRETARY,
    flatId: 'flat-sec',
    displayName: 'S',
    preferredLocale: 'en',
  },
  chairman: {
    id: 'chair-1',
    role: Role.CHAIRMAN,
    flatId: null,
    displayName: 'C',
    preferredLocale: 'en',
  },
  resident: {
    id: 'res-1',
    role: Role.RESIDENT,
    flatId: FLAT,
    displayName: 'R',
    preferredLocale: 'en',
  },
  treasurer: {
    id: 'treas-1',
    role: Role.TREASURER,
    flatId: 'flat-t',
    displayName: 'T',
    preferredLocale: 'en',
  },
} as const;

function user(role: Role, flatId: string | null = 'flat-1'): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

const noticeRecord: NoticeRecord = {
  id: 'n1',
  title: 'T',
  body: 'B',
  category: NoticeCategory.GENERAL,
  isPinned: false,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

function setup(repo: Partial<NoticesRepository> = {}) {
  const base = {
    create: vi.fn().mockResolvedValue(noticeRecord),
    countFlats: vi.fn().mockResolvedValue(10),
    listPage: vi.fn().mockResolvedValue({ rows: [noticeRecord], total: 1 }),
    readNoticeIds: vi.fn().mockResolvedValue(new Set(['n1'])),
    readFlatCounts: vi.fn().mockResolvedValue(new Map([['n1', 4]])),
    exists: vi.fn().mockResolvedValue(true),
    upsertReceipt: vi
      .fn()
      .mockResolvedValue(new Date('2026-01-02T00:00:00.000Z')),
    ...repo,
  };
  const record = vi.fn().mockResolvedValue(undefined);
  const audit: IAuditLogger = { record };
  const service = new NoticesService(
    base as unknown as NoticesRepository,
    audit,
  );
  return { service, base, record };
}

function dto(category: NoticeCategory): CreateNoticeDto {
  return { title: 'T', body: 'B', category };
}

describe('NoticesService.create', () => {
  it('lets the Secretary post a general notice and audits it', async () => {
    const { service, record } = setup();
    const result = await service.create(
      user(Role.SECRETARY),
      dto(NoticeCategory.GENERAL),
    );
    expect(result.readCount).toBe(0);
    expect(result.totalFlats).toBe(10);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'NOTICE_CREATED' }),
    );
  });

  it('returns 403 when a Secretary posts an EMERGENCY notice', async () => {
    const { service, base } = setup();
    await expect(
      service.create(user(Role.SECRETARY), dto(NoticeCategory.EMERGENCY)),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(base.create).not.toHaveBeenCalled();
  });

  it('lets the Chairman post EMERGENCY notices', async () => {
    const { service } = setup();
    await expect(
      service.create(user(Role.CHAIRMAN), dto(NoticeCategory.EMERGENCY)),
    ).resolves.toBeDefined();
  });

  it.each([Role.RESIDENT, Role.GUARD, Role.TREASURER])(
    'returns 403 for %s',
    async (role) => {
      const { service } = setup();
      await expect(
        service.create(user(role), dto(NoticeCategory.GENERAL)),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );
});

describe('NoticesService.list', () => {
  it.each([Role.CHAIRMAN, Role.SECRETARY, Role.TREASURER])(
    'includes readCount/totalFlats for %s',
    async (role) => {
      const { service } = setup();
      const page = await service.list(user(role), 1, 20);
      expect(page.items[0]).toMatchObject({
        hasRead: true,
        readCount: 4,
        totalFlats: 10,
      });
      expect(page).toMatchObject({ page: 1, limit: 20, total: 1 });
    },
  );

  it.each([Role.GUARD, Role.RESIDENT])(
    'omits the breakdown for %s and never queries it',
    async (role) => {
      const { service, base } = setup();
      const page = await service.list(user(role), 1, 20);
      const item = page.items[0] as Record<string, unknown>;
      expect(item.hasRead).toBe(true);
      expect('readCount' in item).toBe(false);
      expect('totalFlats' in item).toBe(false);
      expect(base.readFlatCounts).not.toHaveBeenCalled();
    },
  );
});

describe('NoticesService.markRead', () => {
  it('upserts the receipt with the caller flat (idempotent repository call)', async () => {
    const { service, base } = setup();
    const result = await service.markRead(user(Role.GUARD, null), 'n1');
    expect(base.upsertReceipt).toHaveBeenCalledWith('n1', 'u1', null);
    expect(result).toEqual({
      noticeId: 'n1',
      hasRead: true,
      readAt: '2026-01-02T00:00:00.000Z',
    });
  });

  it('returns 404 for an unknown notice', async () => {
    const { service, base } = setup({
      exists: vi.fn().mockResolvedValue(false),
    });
    await expect(
      service.markRead(user(Role.RESIDENT), 'missing'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(base.upsertReceipt).not.toHaveBeenCalled();
  });
});

describe('Notices API (integration)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const memory = createNoticesMemory(5);
    const moduleRef = await Test.createTestingModule({
      controllers: [NoticesController],
      providers: [
        NoticesService,
        RbacGuard,
        Reflector,
        noopAuditProvider,
        { provide: NoticesRepository, useValue: memory },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(createStubJwtGuard(NOTICE_PERSONAS))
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

  it('GENERAL publish, idempotent read, committee readCount; EMERGENCY RBAC', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/api/v1/notices')
      .set(testUserHeader('secretary'))
      .send(dto(NoticeCategory.GENERAL));
    expect(created.status).toBe(201);
    const noticeId = (created.body as { id: string }).id;

    for (let i = 0; i < 2; i += 1) {
      const read = await request(server)
        .post(`/api/v1/notices/${noticeId}/read`)
        .set(testUserHeader('resident'));
      expect(read.status).toBe(200);
    }

    const committee = await request(server)
      .get('/api/v1/notices?page=1&limit=20')
      .set(testUserHeader('treasurer'));
    const item = (
      committee.body as { items: { id: string; readCount: number }[] }
    ).items.find((n) => n.id === noticeId);
    expect(item?.readCount).toBe(1);

    expect(
      (
        await request(server)
          .post('/api/v1/notices')
          .set(testUserHeader('secretary'))
          .send(emergencyDto())
      ).status,
    ).toBe(403);
    expect(
      (
        await request(server)
          .post('/api/v1/notices')
          .set(testUserHeader('chairman'))
          .send(emergencyDto())
      ).status,
    ).toBe(201);
  });
});
