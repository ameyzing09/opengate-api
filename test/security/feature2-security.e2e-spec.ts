import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DeliveryPartner } from '../../src/common/enums/delivery-partner.enum.js';
import { GateEntryStatus } from '../../src/common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../src/common/enums/gate-entry-type.enum.js';
import { Role } from '../../src/common/enums/role.enum.js';
import type { GateEntryDomain } from '../../src/modules/gate/gate.types.js';
import { GateEntryRoleMapper } from '../../src/modules/gate/mappers/gate-entry-role.mapper.js';
import {
  bootCommunityApp,
  HOUR,
  type CommunityHarness,
} from '../community/community-app.helper.js';
import { flatIdOf } from './feature2-security.helpers.js';

const GUARD_ALLOWLIST = [
  'id',
  'clientIdempotencyKey',
  'flatId',
  'wing',
  'flatNumber',
  'entryType',
  'status',
  'visitorName',
  'deliveryPartner',
  'vehicleNumber',
  'isHighPriority',
  'hasPhoto',
  'isOfflineCaptured',
  'clientCapturedAt',
  'decidedAt',
  'createdAt',
].sort();

function fullyPopulatedEntry(): GateEntryDomain {
  return {
    id: 'e1',
    clientIdempotencyKey: 'k1',
    flatId: 'f1',
    wing: 'B',
    flatNumber: '304',
    loggedByGuardId: 'guard-user-id',
    decidedByResidentId: 'resident-user-id',
    entryType: GateEntryType.DELIVERY,
    status: GateEntryStatus.APPROVED,
    visitorName: 'Courier',
    deliveryPartner: DeliveryPartner.AMAZON,
    vehicleNumber: 'MH12AB1234',
    note: 'kyc/private/b304/passport-scan.pdf',
    photoObjectKey: 'kyc/private/b304/photo.jpg',
    isOfflineCaptured: true,
    clientCapturedAt: new Date('2026-01-01T00:00:00.000Z'),
    decidedAt: new Date('2026-01-01T00:05:00.000Z'),
    createdAt: new Date('2026-01-01T00:00:01.000Z'),
  };
}

describe('Feature 2 security — guard allowlist (regression)', () => {
  const mapper = new GateEntryRoleMapper();

  it('emits exactly the allowlisted keys when every optional field is set', () => {
    const dto = mapper.mapForRole(Role.GUARD, fullyPopulatedEntry());
    expect(Object.keys(dto).sort()).toEqual(GUARD_ALLOWLIST);
  });

  it('strips unknown / future domain properties automatically', () => {
    const grown = Object.assign(fullyPopulatedEntry(), {
      residentPhone: '+919999999999',
      residentEmail: 'leak@opengate.local',
      kycPath: 'kyc/private/leak.pdf',
      passwordHash: '$2b$10$leak',
    });
    const dto = mapper.mapForRole(Role.GUARD, grown);
    const keys = Object.keys(dto);
    expect(keys.every((key) => GUARD_ALLOWLIST.includes(key))).toBe(true);
    expect(JSON.stringify(dto)).not.toMatch(/leak|kyc\/private|\+91/);
    expect(keys).not.toContain('note');
    expect(keys).not.toContain('photoObjectKey');
    expect(keys).not.toContain('decidedByResidentId');
    expect(keys).not.toContain('loggedByGuardId');
  });
});

describe('Feature 2 security — audit lock & guest-pass IDOR (e2e)', () => {
  let h: CommunityHarness;
  let flatA101Id: string;
  const passIds: string[] = [];

  beforeAll(async () => {
    h = await bootCommunityApp();
    flatA101Id = await flatIdOf(h, 'A-101');
  }, 120_000);

  afterAll(async () => {
    await h?.prisma.guestPass.deleteMany({ where: { id: { in: passIds } } });
    await h?.app.close();
  });

  it('GET /audit-logs is Chairman-only (403 for every other role, 401 anon)', async () => {
    for (const key of ['secretary', 'treasurer', 'a101', 'guard'] as const) {
      const res = await h.http().get('/api/v1/audit-logs').set(h.auth(key));
      expect(res.status, `${key} on GET /audit-logs`).toBe(403);
      expect(res.body).not.toHaveProperty('items');
    }
    expect((await h.http().get('/api/v1/audit-logs')).status).toBe(401);
    const ok = await h.http().get('/api/v1/audit-logs').set(h.auth('chairman'));
    expect(ok.status).toBe(200);
  });

  it('audit-logs exposes no write routes (POST/PUT/PATCH/DELETE → 404/405)', async () => {
    const paths = [
      '/api/v1/audit-logs',
      '/api/v1/audit-logs/00000000-0000-4000-8000-000000000000',
    ];
    for (const path of paths) {
      for (const method of ['post', 'put', 'patch', 'delete'] as const) {
        const res = await h
          .http()
          [method](path)
          .set(h.auth('chairman'))
          .send({ action: 'TAMPER' });
        expect([404, 405], `${method.toUpperCase()} ${path}`).toContain(
          res.status,
        );
      }
    }
  });

  async function createB304Pass(): Promise<{ id: string; otpCode: string }> {
    const created = await h
      .http()
      .post('/api/v1/gate/passes')
      .set(h.auth('b304'))
      .send({
        guestName: 'B-304 private guest',
        validFrom: new Date().toISOString(),
        validUntil: new Date(Date.now() + 4 * HOUR).toISOString(),
      });
    expect(created.status).toBe(201);
    const pass = created.body as { id: string; otpCode: string };
    passIds.push(pass.id);
    return pass;
  }

  async function expectPassUntouched(id: string): Promise<void> {
    const row = await h.prisma.guestPass.findUniqueOrThrow({ where: { id } });
    expect(row.revokedAt).toBeNull();
    expect(row.usedAt).toBeNull();
  }

  it('A-101 resident cannot view or revoke a B-304 guest pass', async () => {
    const pass = await createB304Pass();
    const list = await h.http().get('/api/v1/gate/passes').set(h.auth('a101'));
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).not.toContain(pass.id);
    expect(JSON.stringify(list.body)).not.toContain('B-304 private guest');

    const view = await h
      .http()
      .get(`/api/v1/gate/passes/${pass.id}`)
      .set(h.auth('a101'));
    expect([403, 404]).toContain(view.status);

    const revoke = await h
      .http()
      .delete(`/api/v1/gate/passes/${pass.id}`)
      .set(h.auth('a101'));
    expect([403, 404]).toContain(revoke.status);
    expect(JSON.stringify(revoke.body)).not.toContain(pass.otpCode);
    await expectPassUntouched(pass.id);

    const ownerRevoke = await h
      .http()
      .delete(`/api/v1/gate/passes/${pass.id}`)
      .set(h.auth('b304'));
    expect(ownerRevoke.status).toBe(200);
  });

  it('a B-304 OTP cannot be redeemed against A-101 at the gate', async () => {
    const pass = await createB304Pass();
    const replay = await h
      .http()
      .post('/api/v1/gate/passes/verify')
      .set(h.auth('guard'))
      .send({ flatId: flatA101Id, otpCode: pass.otpCode });
    expect([200, 201]).not.toContain(replay.status);
    await expectPassUntouched(pass.id);
  });
});
