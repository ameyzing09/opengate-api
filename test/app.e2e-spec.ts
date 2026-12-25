import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import type { FastifyInstance } from 'fastify';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AiWorkerModule } from '../src/infrastructure/ai-worker/ai-worker.module.js';
import { DatabaseModule } from '../src/infrastructure/database/database.module.js';
import { PrismaService } from '../src/infrastructure/database/prisma.service.js';
import { ApiVersionInterceptor } from '../src/common/interceptors/api-version.interceptor.js';
import { HealthModule } from '../src/modules/health/health.module.js';

describe('Health (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [DatabaseModule, HealthModule, AiWorkerModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        ping: () => Promise.resolve(true),
        $connect: () => Promise.resolve(undefined),
        $disconnect: () => Promise.resolve(undefined),
      })
      .compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.useGlobalInterceptors(new ApiVersionInterceptor());
    await app.init();
    const fastify = app.getHttpAdapter().getInstance() as FastifyInstance;
    await fastify.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /health reports postgres up and aiWorker disabled', async () => {
    process.env.AI_WORKER_ENABLED = 'false';
    const response = await request(app.getHttpServer()).get('/health').expect(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      postgres: 'up',
      aiWorker: 'disabled',
    });
    const version = (response.body as { version?: string }).version;
    expect(typeof version).toBe('string');
    expect(version?.length).toBeGreaterThan(0);
  });
});