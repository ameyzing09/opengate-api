import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bootV080App, cleanupV080, createApp, NATIVE, PASSWORD, PHONE_E164, PHONE_LOCAL,
  prepareEmptyBootstrapSchema, rebootV080, withIsolatedDatabase, type V080Harness,
} from './v080-app.helper.js';
import request from 'supertest';
import * as x from './v080-native-and-onboarding.helpers.js';

describe('v0.8 native auth and society onboarding (adversarial, real PostgreSQL)', () => {
  describe('2. bootstrap concurrency lock', () => {
    it('allows exactly one of five parallel bootstrap calls', async () => {
      prepareEmptyBootstrapSchema();
      await withIsolatedDatabase(async () => {
        const app = await createApp();
        const body = x.bootstrapBody();
        const results = await Promise.all(Array.from({ length: 5 }, () =>
          requestBoot(app, body)));
        const created = results.filter((r) => r.status === 201);
        const conflict = results.filter((r) => r.status === 409
          && (r.body as { code: string }).code === 'ALREADY_BOOTSTRAPPED');
        expect(created).toHaveLength(1);
        expect(conflict).toHaveLength(4);
        await app.close();
      });
    }, 120_000);
  });

  describe('shared society harness', () => {
    let h: V080Harness;
    beforeAll(async () => { h = await bootV080App(); }, 120_000);
    afterAll(async () => { if (h) { await cleanupV080(h); await h.app.close(); } });

    describe('1. native refresh reuse and cookie isolation', () => {
      it('native login returns JSON refreshToken and sets no opengate_refresh cookie', async () => {
        const res = await h.http().post('/api/v1/auth/login').set(NATIVE)
          .send({ identifier: 'v080-a101@opengate.local', secret: PASSWORD });
        expect([200, 201]).toContain(res.status);
        expect((res.body as { refreshToken?: string }).refreshToken).toEqual(expect.any(String));
        expect(x.cookieHasRefresh(res.headers)).toBe(false);
      });

      it('rotates once, then reuse returns 401 and revokes remaining refresh tokens', async () => {
        const first = await nativeLogin(h, 'v080-a101@opengate.local');
        const second = await nativeLogin(h, 'v080-a101@opengate.local');
        const rotated = await h.http().post('/api/v1/auth/refresh').set(NATIVE)
          .send({ refreshToken: first });
        expect([200, 201]).toContain(rotated.status);
        const replay = await h.http().post('/api/v1/auth/refresh').set(NATIVE)
          .send({ refreshToken: first });
        expect(replay.status).toBe(401);
        expect((await h.http().post('/api/v1/auth/refresh').set(NATIVE)
          .send({ refreshToken: second })).status).toBe(401);
        expect((await h.http().post('/api/v1/auth/refresh').set(NATIVE)
          .send({ refreshToken: (rotated.body as { refreshToken: string }).refreshToken })).status)
          .toBe(401);
      });

      it('phone-only user logs in with 9876543210 and +919876543210', async () => {
        for (const identifier of [PHONE_LOCAL, PHONE_E164]) {
          const res = await h.http().post('/api/v1/auth/login').set(NATIVE)
            .send({ identifier, secret: PASSWORD });
          expect([200, 201], identifier).toContain(res.status);
          expect((res.body as { refreshToken?: string }).refreshToken).toEqual(expect.any(String));
        }
      });
    });

    describe('3. invite and family join races', () => {
      beforeAll(async () => { await h.app.close(); h = await bootV080App(); }, 120_000);

      it('single-use flat invite yields one 201 under five parallel activations', async () => {
        await x.seedFlatInvite(h, h.flats.race, x.FLAT_CODE);
        const results = await Promise.all([0, 1, 2, 3, 4].map((i) =>
          h.http().post('/api/v1/onboarding/activate')
            .send(x.activateBody('FLAT_INVITE', 'V', '801', x.FLAT_CODE, `98000110${10 + i}`))));
        expect(results.filter((r) => r.status === 201)).toHaveLength(1);
        expect(results.filter((r) => r.status === 409 || r.status === 400)).toHaveLength(4);
      });

      it('family invite maxUses=2 yields two 201s and never exceeds the CHECK', async () => {
        h = await rebootV080(h);
        const id = await x.seedFamilyInvite(h, h.flats.family, 2);
        const results = await Promise.all([0, 1, 2, 3].map((i) =>
          h.http().post('/api/v1/onboarding/activate')
            .send(x.activateBody('FAMILY_JOIN', 'V', '802', x.FAMILY_CODE, `98000120${10 + i}`))));
        expect(results.filter((r) => r.status === 201)).toHaveLength(2);
        expect(results.filter((r) => r.status === 409)).toHaveLength(2);
        const row = await h.prisma.familyJoinInvite.findUniqueOrThrow({ where: { id } });
        expect(row.usesCount).toBeLessThanOrEqual(row.maxUses);
        expect(row.usesCount).toBe(2);
      });

      it('rejects expired or revoked invite and guard-provision tokens', async () => {
        h = await rebootV080(h);
        await x.seedFlatInvite(h, h.flats.expire, x.EXPIRED_CODE, { expiresAt: new Date(0) });
        await x.seedFlatInvite(h, h.flats.expire, x.REVOKED_CODE, { revokedAt: new Date() });
        for (const code of [x.EXPIRED_CODE, x.REVOKED_CODE]) {
          const res = await h.http().post('/api/v1/onboarding/activate')
            .send(x.activateBody('FLAT_INVITE', 'V', '804', code, '9800013099'));
          expect([400, 401, 409, 410]).toContain(res.status);
        }
        await assertGuardTokensRejected(h);
      });
    });

    describe('4. RBAC, cross-flat IDOR, privacy wall', () => {
      beforeAll(async () => { h = await rebootV080(h); }, 120_000);

      it('GUARD, RESIDENT, and TREASURER are 403 on every committee onboarding endpoint', async () => {
        for (const who of ['guard', 'a101', 'treasurer'] as const) {
          for (const call of x.committeeCalls()) {
            expect((await x.sendAs(h, who, call)).status, `${who} ${call.path}`).toBe(403);
          }
        }
      });

      it('A-101 cannot revoke B-304 family invite and public discovery leaks zero PII', async () => {
        const inviteId = await x.seedFamilyInvite(h, h.flats.b304, 2);
        const del = await h.http().delete(`/api/v1/onboarding/family-invite/${inviteId}`)
          .set(h.auth('a101'));
        expect(del.status).toBe(404);
        expect((await h.prisma.familyJoinInvite.findUniqueOrThrow({ where: { id: inviteId } }))
          .revokedAt).toBeNull();
        for (const path of x.publicPaths()) {
          const res = await h.http().get(path);
          expect(res.status, path).toBe(200);
          expect(x.piiHits(res.body), path).toEqual([]);
        }
      });

      it('requests and guard redeem hide secrets; CSV formula names are neutralized', async () => {
        await assertSecretsAndCsv(h);
      });
    });
  });
});

async function nativeLogin(h: V080Harness, identifier: string): Promise<string> {
  const res = await h.http().post('/api/v1/auth/login').set(NATIVE)
    .send({ identifier, secret: PASSWORD });
  expect([200, 201]).toContain(res.status);
  return (res.body as { refreshToken: string }).refreshToken;
}

async function requestBoot(app: V080Harness['app'], body: object) {
  return request(app.getHttpServer()).post('/api/v1/onboarding/bootstrap').send(body);
}

async function assertGuardTokensRejected(h: V080Harness): Promise<void> {
  const created = await h.http().post('/api/v1/onboarding/guards').set(h.auth('chairman'))
    .send({ displayName: 'V080 Guard', phone: '9800013088', pin: x.GUARD_PIN });
  expect(created.status).toBe(201);
  const qr = await h.http().post(`/api/v1/onboarding/guards/${(created.body as { id: string }).id}/provision-qr`)
    .set(h.auth('chairman'));
  expect(qr.status).toBe(201);
  const token = decodeGuard((qr.body as { guardQrPayload: string }).guardQrPayload);
  const redeem = await h.http().post('/api/v1/onboarding/guard-provision/redeem').send({ token });
  expect(redeem.status).toBe(201);
  expect(x.secretHits(redeem.body)).toBe(false);
  expect((await h.http().post('/api/v1/onboarding/guard-provision/redeem').send({ token })).status)
    .toBeGreaterThanOrEqual(400);
  const expired = await h.http().post('/api/v1/onboarding/guard-provision/redeem')
    .send({ token: 'expired-guard-token-value' });
  expect([400, 401, 404, 410]).toContain(expired.status);
}

async function assertSecretsAndCsv(h: V080Harness): Promise<void> {
  const submitted = await h.http().post('/api/v1/onboarding/register-request').send({
    wing: 'A', flatNumber: '101', displayName: 'Queue User', phone: '9800013077',
    password: PASSWORD, residentType: 'OWNER',
  });
  expect(submitted.status).toBe(201);
  const list = await h.http().get('/api/v1/onboarding/requests').set(h.auth('chairman'));
  expect(list.status).toBe(200);
  expect(JSON.stringify(list.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  const csv = 'wing,flatNumber,occupancyStatus,primaryName,phone,email,residentType,vehiclePlates\n'
    + 'V,803,VACANT,"=HYPERLINK(""http://evil.example"")",9800013066,,OWNER,';
  const commit = await h.http().post('/api/v1/onboarding/import/residents/commit')
    .set(h.auth('chairman')).send({ csv });
  expect(commit.status).toBe(201);
  const slip = (commit.body as { slips: Array<{ targetName: string }> }).slips[0];
  expect(slip?.targetName.startsWith('=')).toBe(false);
  expect(slip?.targetName.startsWith("'=")).toBe(true);
}

function decodeGuard(payload: string): string {
  const raw = payload.slice('OPENGATE:GUARD:v1:'.length);
  return (JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as { t: string }).t;
}
