import 'reflect-metadata';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { GlobalHttpExceptionFilter } from '../../src/common/filters/http-exception.filter.js';
import { ApiVersionInterceptor } from '../../src/common/interceptors/api-version.interceptor.js';
import { AuditModule } from '../../src/infrastructure/audit/audit.module.js';
import { DatabaseModule } from '../../src/infrastructure/database/database.module.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { AmenitiesModule } from '../../src/modules/amenities/amenities.module.js';
import { AuditLogsModule } from '../../src/modules/audit/audit-logs.module.js';
import { AuthModule } from '../../src/modules/auth/auth.module.js';
import { DailyHelpModule } from '../../src/modules/daily-help/daily-help.module.js';
import { DirectoryModule } from '../../src/modules/directory/directory.module.js';
import { GateModule } from '../../src/modules/gate/gate.module.js';
import { HandoverModule } from '../../src/modules/handover/handover.module.js';
import { HelpdeskModule } from '../../src/modules/helpdesk/helpdesk.module.js';
import { KycModule } from '../../src/modules/kyc/kyc.module.js';
import { LedgerModule } from '../../src/modules/ledger/ledger.module.js';
import { NoticesModule } from '../../src/modules/notices/notices.module.js';
import { PollsModule } from '../../src/modules/polls/polls.module.js';
import { VehiclesModule } from '../../src/modules/vehicles/vehicles.module.js';
import { VendorsModule } from '../../src/modules/vendors/vendors.module.js';

process.env.STORAGE_DRIVER ??= 'memory';

export const HOUR = 60 * 60 * 1000;
const PASSWORD = 'Test@1234';

export const USERS = {
  chairman: {
    email: 'e2e-chairman@opengate.local',
    role: 'CHAIRMAN',
    flat: 'A-101',
  },
  secretary: {
    email: 'e2e-secretary@opengate.local',
    role: 'SECRETARY',
    flat: 'C-202',
  },
  treasurer: {
    email: 'e2e-treasurer@opengate.local',
    role: 'TREASURER',
    flat: 'C-202',
  },
  guard: { email: 'e2e-guard@opengate.local', role: 'GUARD', flat: null },
  a101: {
    email: 'e2e-a101-mom@opengate.local',
    role: 'RESIDENT',
    flat: 'A-101',
  },
  a101Dad: {
    email: 'e2e-a101-dad@opengate.local',
    role: 'RESIDENT',
    flat: 'A-101',
  },
  b304: { email: 'e2e-b304@opengate.local', role: 'RESIDENT', flat: 'B-304' },
} as const;
export type UserKey = keyof typeof USERS;

export type CommunityHarness = {
  app: INestApplication<App>;
  prisma: PrismaService;
  flatA101Id: string;
  http: () => ReturnType<typeof request>;
  auth: (key: UserKey) => { Authorization: string };
};

export async function bootCommunityApp(): Promise<CommunityHarness> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      DatabaseModule,
      AuditModule,
      AuthModule,
      GateModule,
      NoticesModule,
      PollsModule,
      AuditLogsModule,
      DailyHelpModule,
      VehiclesModule,
      HelpdeskModule,
      AmenitiesModule,
      DirectoryModule,
      KycModule,
      HandoverModule,
      VendorsModule,
      LedgerModule,
    ],
  }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
  );
  const fastify = app.getHttpAdapter().getInstance();
  await fastify.register(cookie);
  await fastify.register(multipart, { limits: { fileSize: 2 * 1024 * 1024 } });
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
  await fastify.ready();

  const prisma = app.get(PrismaService);
  const flats = await seedUsers(prisma);
  const tokens = new Map<UserKey, string>();
  for (const key of Object.keys(USERS) as UserKey[]) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: USERS[key].email, secret: PASSWORD });
    tokens.set(key, (res.body as { accessToken: string }).accessToken);
  }
  return {
    app,
    prisma,
    flatA101Id: flats.get('A-101') ?? '',
    http: () => request(app.getHttpServer()),
    auth: (key) => ({ Authorization: `Bearer ${tokens.get(key) ?? ''}` }),
  };
}

async function seedUsers(prisma: PrismaService): Promise<Map<string, string>> {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const flats = new Map<string, string>();
  for (const label of ['A-101', 'B-304', 'C-202']) {
    const [wing, flatNumber] = label.split('-') as [string, string];
    const flat = await prisma.flat.upsert({
      where: { wing_flatNumber: { wing, flatNumber } },
      create: { wing, flatNumber },
      update: {},
    });
    flats.set(label, flat.id);
  }
  for (const u of Object.values(USERS)) {
    const flatId = u.flat ? (flats.get(u.flat) ?? null) : null;
    await prisma.user.upsert({
      where: { email: u.email },
      create: {
        email: u.email,
        displayName: u.email,
        passwordHash,
        role: u.role,
        flatId,
      },
      update: { passwordHash, role: u.role, flatId },
    });
  }
  return flats;
}
