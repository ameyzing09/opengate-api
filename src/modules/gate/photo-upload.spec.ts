import multipart from '@fastify/multipart';
import { INestApplication, ValidationPipe } from '@nestjs/common';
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
import { GlobalHttpExceptionFilter } from '../../common/filters/http-exception.filter.js';
import { OBJECT_STORAGE } from '../../common/interfaces/object-storage.interface.js';
import { Role } from '../../common/enums/role.enum.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { InMemoryObjectStorage } from '../../infrastructure/storage/in-memory-object-storage.js';
import { MAX_IMAGE_BYTES } from '../../infrastructure/storage/image-upload.validator.js';
import {
  createStubJwtGuard,
  testUserHeader,
} from '../../test/stub-jwt.guard.js';
import { GateController } from './gate.controller.js';
import { GateDecisionService } from './gate-decision.service.js';
import { GatePassService } from './gate-pass.service.js';
import { GatePhotoService } from './gate-photo.service.js';
import { GateRepository } from './gate.repository.js';
import { GateService } from './gate.service.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);

const ENTRY_ID = '55555555-5555-4555-8555-555555555555';
const FLAT = '11111111-1111-4111-8111-111111111111';

const USERS = {
  guard: {
    id: 'guard-1',
    role: Role.GUARD,
    flatId: null,
    displayName: 'G',
    preferredLocale: 'en',
  },
  resident: {
    id: 'resident-1',
    role: Role.RESIDENT,
    flatId: FLAT,
    displayName: 'R',
    preferredLocale: 'en',
  },
} as const;

describe('Gate photo upload API (integration)', () => {
  let app: INestApplication<App>;
  let storage: InMemoryObjectStorage;
  let photoObjectKey: string;
  const findEntryById = vi.fn();

  beforeEach(async () => {
    storage = new InMemoryObjectStorage();
    photoObjectKey = '';
    findEntryById.mockImplementation(() =>
      Promise.resolve({
        flatId: FLAT,
        photoObjectKey,
      }),
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [GateController],
      providers: [
        GateService,
        GatePhotoService,
        RbacGuard,
        Reflector,
        { provide: GateRepository, useValue: { findEntryById } },
        { provide: GateDecisionService, useValue: {} },
        { provide: GatePassService, useValue: {} },
        { provide: OBJECT_STORAGE, useValue: storage },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(createStubJwtGuard(USERS))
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
    await fastify.register(multipart, {
      limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
    });
    await fastify.ready();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  async function upload(
    body: Buffer,
    opts: { filename: string; contentType: string },
  ) {
    return request(app.getHttpServer())
      .post('/api/v1/gate/photos')
      .set(testUserHeader('guard'))
      .attach('file', body, opts);
  }

  it('stores valid JPEG/PNG under gate-photos UUID keys', async () => {
    for (const sample of [
      { body: JPEG, name: 'a.jpg', type: 'image/jpeg', ext: 'jpg' },
      { body: PNG, name: 'b.png', type: 'image/png', ext: 'png' },
    ]) {
      const res = await upload(sample.body, {
        filename: sample.name,
        contentType: sample.type,
      });
      expect(res.status).toBe(201);
      const key = (res.body as { photoObjectKey: string }).photoObjectKey;
      expect(key).toMatch(
        new RegExp(`^gate-photos/\\d{4}/\\d{2}/[0-9a-f-]{36}\\.${sample.ext}$`),
      );
      const stored = await storage.getObject('gate-photos', key);
      expect(stored?.body.equals(sample.body)).toBe(true);
    }
  });

  it('rejects spoofed MIME, SVG/HTML, and files larger than 2MB', async () => {
    const spoof = await upload(Buffer.from('not an image'), {
      filename: 'fake.jpg',
      contentType: 'image/jpeg',
    });
    expect(spoof.status).toBe(400);

    for (const body of [
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      Buffer.from('<html></html>'),
    ]) {
      const res = await upload(body, {
        filename: 'x.bin',
        contentType: 'image/png',
      });
      expect(res.status).toBe(400);
    }

    const huge = Buffer.concat([JPEG, Buffer.alloc(MAX_IMAGE_BYTES)]);
    const big = await upload(huge, {
      filename: 'big.jpg',
      contentType: 'image/jpeg',
    });
    expect(big.status).toBe(413);
  });

  it('GET /entries/:id/photo returns bytes with nosniff', async () => {
    const uploaded = await upload(JPEG, {
      filename: 'gate.jpg',
      contentType: 'image/jpeg',
    });
    photoObjectKey = (uploaded.body as { photoObjectKey: string }).photoObjectKey;

    const res = await request(app.getHttpServer())
      .get(`/api/v1/gate/entries/${ENTRY_ID}/photo`)
      .set(testUserHeader('resident'))
      .buffer(true)
      .parse((res2, cb) => {
        const chunks: Buffer[] = [];
        res2.on('data', (c: Buffer) => chunks.push(c));
        res2.on('end', () => cb(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-type']).toBe('image/jpeg');
    expect(Buffer.isBuffer(res.body)).toBe(true);
    expect((res.body as Buffer).equals(JPEG)).toBe(true);
  });
});