import 'reflect-metadata';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import { ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import { execSync } from 'node:child_process';
import request from 'supertest';
import { GlobalHttpExceptionFilter } from '../../src/common/filters/http-exception.filter.js';
import { ApiVersionInterceptor } from '../../src/common/interceptors/api-version.interceptor.js';
import { AuditModule } from '../../src/infrastructure/audit/audit.module.js';
import { DatabaseModule } from '../../src/infrastructure/database/database.module.js';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';
import { AuthModule } from '../../src/modules/auth/auth.module.js';
import { NotificationsModule } from '../../src/modules/notifications/notifications.module.js';
import { OnboardingModule } from '../../src/modules/onboarding/onboarding.module.js';

export const PASSWORD = 'Test@1234';
export const NATIVE = { 'X-OpenGate-Client': 'native' };
export const SOCIETY_CODE = 'V080SEC1';
export const PHONE_LOCAL = '9876543210';
export const PHONE_E164 = '+919876543210';
export const PII = {
  name: 'V080SentinelResident',
  phone: '+919800011122',
  email: 'v080-sentinel@opengate.local',
} as const;

export const USERS = {
  chairman: { email: 'v080-chairman@opengate.local', role: 'CHAIRMAN', flat: 'A-101' },
  secretary: { email: 'v080-secretary@opengate.local', role: 'SECRETARY', flat: 'C-202' },
  treasurer: { email: 'v080-treasurer@opengate.local', role: 'TREASURER', flat: 'C-202' },
  guard: { email: 'v080-guard@opengate.local', role: 'GUARD', flat: null },
  a101: { email: 'v080-a101@opengate.local', role: 'RESIDENT', flat: 'A-101' },
  b304: { email: 'v080-b304@opengate.local', role: 'RESIDENT', flat: 'B-304' },
} as const;
export type UserKey = keyof typeof USERS;

export type V080Harness = {
  app: NestFastifyApplication;
  prisma: PrismaService;
  http: () => ReturnType<typeof request>;
  auth: (key: UserKey) => { Authorization: string };
  flats: Record<'a101' | 'b304' | 'race' | 'family' | 'csv' | 'expire', string>;
};

export async function bootV080App(): Promise<V080Harness> {
  const app = await createApp();
  const prisma = app.get(PrismaService);
  const flats = await seedWorld(prisma);
  const tokens = new Map<UserKey, string>();
  for (const key of Object.keys(USERS) as UserKey[]) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: USERS[key].email, secret: PASSWORD });
    tokens.set(key, (res.body as { accessToken: string }).accessToken);
  }
  return {
    app, prisma, flats,
    http: () => request(app.getHttpServer()),
    auth: (key) => ({ Authorization: `Bearer ${tokens.get(key) ?? ''}` }),
  };
}

export async function createApp(): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [DatabaseModule, AuditModule, AuthModule, NotificationsModule, OnboardingModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  const fastify = app.getHttpAdapter().getInstance();
  await fastify.register(cookie);
  await fastify.register(multipart, { limits: { fileSize: 2 * 1024 * 1024 } });
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalInterceptors(new ApiVersionInterceptor());
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, forbidNonWhitelisted: true, transform: true,
  }));
  await app.init();
  await fastify.ready();
  return app;
}

export async function withIsolatedDatabase<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.env.DATABASE_URL ?? '';
  process.env.DATABASE_URL = isolatedUrl(original);
  try {
    return await fn();
  } finally {
    process.env.DATABASE_URL = original;
  }
}

export function prepareEmptyBootstrapSchema(): void {
  const original = process.env.DATABASE_URL ?? '';
  const url = isolatedUrl(original);
  execSync('pnpm exec prisma db execute --schema prisma/schema.prisma --stdin', {
    input: 'DROP SCHEMA IF EXISTS v080_boot CASCADE; CREATE SCHEMA v080_boot;',
    env: { ...process.env, DATABASE_URL: original },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  execSync('pnpm exec prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: url },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function isolatedUrl(raw: string): string {
  return raw.includes('schema=')
    ? raw.replace(/schema=[^&]+/, 'schema=v080_boot')
    : `${raw}${raw.includes('?') ? '&' : '?'}schema=v080_boot`;
}

async function seedWorld(prisma: PrismaService): Promise<V080Harness['flats']> {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const flats = {
    a101: await upsertFlat(prisma, 'A', '101'),
    b304: await upsertFlat(prisma, 'B', '304'),
    race: await upsertFlat(prisma, 'V', '801'),
    family: await upsertFlat(prisma, 'V', '802'),
    csv: await upsertFlat(prisma, 'V', '803'),
    expire: await upsertFlat(prisma, 'V', '804'),
  };
  await upsertFlat(prisma, 'C', '202');
  await seedUsers(prisma, passwordHash, flats.a101);
  await seedSociety(prisma);
  return flats;
}

async function seedUsers(
  prisma: PrismaService, passwordHash: string, a101: string,
): Promise<void> {
  for (const u of Object.values(USERS)) {
    const flatId = u.flat ? await flatIdOf(prisma, u.flat) : null;
    await prisma.user.upsert({
      where: { email: u.email },
      create: { email: u.email, displayName: u.email, passwordHash, role: u.role, flatId },
      update: { passwordHash, role: u.role, flatId },
    });
  }
  await prisma.user.upsert({
    where: { phone: PHONE_E164 },
    create: {
      phone: PHONE_E164, displayName: PII.name, passwordHash,
      role: 'RESIDENT', flatId: a101, email: null,
    },
    update: { passwordHash, displayName: PII.name, email: null, flatId: a101 },
  });
}

async function seedSociety(prisma: PrismaService): Promise<void> {
  await prisma.societyConfig.upsert({
    where: { id: 'default' },
    create: {
      id: 'default', societyName: 'V080 Society', societyCode: SOCIETY_CODE,
      publicBaseUrl: 'http://localhost:3000', gateNames: ['Main'],
      isBootstrapped: true, selfRegistrationEnabled: true, bootstrappedAt: new Date(),
    },
    update: { societyCode: SOCIETY_CODE, selfRegistrationEnabled: true, isBootstrapped: true },
  });
}

async function upsertFlat(prisma: PrismaService, wing: string, flatNumber: string) {
  const row = await prisma.flat.upsert({
    where: { wing_flatNumber: { wing, flatNumber } },
    create: { wing, flatNumber },
    update: {},
  });
  return row.id;
}

async function flatIdOf(prisma: PrismaService, label: string): Promise<string> {
  const [wing, flatNumber] = label.split('-') as [string, string];
  return (await prisma.flat.findUniqueOrThrow({
    where: { wing_flatNumber: { wing, flatNumber } },
  })).id;
}

export async function rebootV080(h: V080Harness): Promise<V080Harness> {
  await h.app.close();
  return bootV080App();
}

export async function cleanupV080(h: V080Harness): Promise<void> {
  const flatIds = Object.values(h.flats);
  await h.prisma.flatActivationInvite.deleteMany({ where: { flatId: { in: flatIds } } });
  await h.prisma.familyJoinInvite.deleteMany({ where: { flatId: { in: flatIds } } });
  await h.prisma.residentRegistrationRequest.deleteMany({ where: { flatId: { in: flatIds } } });
  await h.prisma.guardProvisionToken.deleteMany({
    where: { createdByUser: { email: { startsWith: 'v080-' } } },
  });
  const emails = Object.values(USERS).map((u) => u.email);
  await h.prisma.user.deleteMany({
    where: { OR: [{ email: { in: [...emails, PII.email] } }, { phone: PHONE_E164 },
      { email: { startsWith: 'v080-' } }, { phone: { startsWith: '+9198000' } }] },
  });
}
