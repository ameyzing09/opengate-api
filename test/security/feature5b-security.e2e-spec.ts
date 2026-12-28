import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootCommunityApp, type CommunityHarness, USERS } from '../community/community-app.helper.js';
import { guardCalls } from './feature5b-security.calls.js';
import * as x from './feature5b-security.helpers.js';
import * as seed from './feature5b-security.seed.js';

describe('Feature 5B adversarial security (real PostgreSQL + storage)', () => {
  let h: CommunityHarness;
  let a101 = '';
  let b304 = '';
  let ids: x.SeedIds = { expenseId: '', vendorId: '', publicDocId: '', secretDocId: '' };

  beforeAll(async () => {
    h = await bootCommunityApp();
    a101 = h.flatA101Id;
    b304 = await x.flatId(h, 'B', '304');
    ids = await seed.seedFeature5b(h, a101, b304);
    expect(ids.expenseId && ids.publicDocId && ids.secretDocId).toBeTruthy();
  }, 120_000);

  afterAll(async () => {
    if (h) await seed.cleanupFeature5b(h);
    await h?.app.close();
  });

  describe('1. treasurer-only defaulter list and financial privacy', () => {
    it('RESIDENT, GUARD, SECRETARY, and CHAIRMAN get 403 with zero defaulter data', async () => {
      for (const who of ['a101', 'guard', 'secretary', 'chairman'] as const) {
        const res = await h.http().get('/api/v1/ledger/defaulters').set(h.auth(who));
        expect(res.status, who).toBe(403);
        expect(x.defaulterLeaks(res.body), who).toBe(false);
      }
    });

    it('TREASURER sees overdue A-101, excludes paid B-304, and writes DEFAULTER_LIST_VIEWED', async () => {
      const res = await h.http().get('/api/v1/ledger/defaulters').set(h.auth('treasurer'));
      expect(res.status).toBe(200);
      const rows = (res.body as { data: Array<{ wing: string; flatNumber: string }> }).data;
      expect(rows.some((r) => r.wing === 'A' && r.flatNumber === '101')).toBe(true);
      expect(rows.some((r) => r.wing === 'B' && r.flatNumber === '304')).toBe(false);
      const treasurer = await h.prisma.user.findUniqueOrThrow({ where: { email: USERS.treasurer.email } });
      const audit = await h.prisma.auditLog.findFirst({
        where: { action: 'DEFAULTER_LIST_VIEWED', actorId: treasurer.id },
        orderBy: { createdAt: 'desc' },
      });
      expect(audit).toBeTruthy();
    });

    it('RESIDENT summary and expenses leak zero per-flat dues or receipt storage paths', async () => {
      const summary = await h.http().get('/api/v1/ledger/summary').set(h.auth('a101'));
      const expenses = await h.http().get('/api/v1/ledger/expenses').set(h.auth('a101'));
      expect(summary.status).toBe(200);
      expect(expenses.status).toBe(200);
      expect(x.leakHits(summary.body)).toEqual([]);
      expect(x.leakHits(expenses.body)).toEqual([]);
    });

    it('GUARD is 403 on every handover, vendors, and ledger endpoint', async () => {
      for (const call of guardCalls({ a101, billId: x.BILL_A101, ...ids, docId: ids.secretDocId })) {
        const res = await x.send(h, 'guard', call);
        expect(res.status, call.path).toBe(403);
        expect(x.defaulterLeaks(res.body), call.path).toBe(false);
      }
    });
  });

  describe('2. NOC and money invariants', () => {
    it('blocks NOC for unpaid A-101 and issues NOC for paid B-304', async () => {
      const before = await h.prisma.nocCertificate.count({ where: { flatId: a101 } });
      const blocked = await h.http().post(`/api/v1/ledger/flats/${a101}/noc`)
        .set(h.auth('treasurer')).send({ purpose: 'F5B-A101-SALE' });
      expect(blocked.status).toBe(409);
      expect((blocked.body as { code: string }).code).toBe('PENDING_DUES_EXIST');
      expect(await h.prisma.nocCertificate.count({ where: { flatId: a101 } })).toBe(before);
      const issued = await h.http().post(`/api/v1/ledger/flats/${b304}/noc`)
        .set(h.auth('treasurer')).send({ purpose: x.NOC_PURPOSE });
      expect(issued.status).toBe(201);
      const nocId = (issued.body as { id: string }).id;
      const treasurer = await h.prisma.user.findUniqueOrThrow({ where: { email: USERS.treasurer.email } });
      expect(await h.prisma.auditLog.findFirst({
        where: { action: 'NOC_ISSUED', actorId: treasurer.id, resource: `ledger/nocs/${nocId}` },
      })).toBeTruthy();
      await assertResidentCannotSeeB304(nocId);
    });

    it('non-Treasurer cannot generate bills, record payment, issue NOC, or log expenses', async () => {
      for (const who of ['a101', 'secretary', 'chairman'] as const) {
        for (const call of x.moneyCalls(a101, x.BILL_A101)) {
          expect((await x.send(h, who, call)).status, `${who} ${call.path}`).toBe(403);
        }
      }
    });
  });

  describe('3. handover vault visibility and atomic role transfer', () => {
    it('RESIDENT cannot stream COMMITTEE_ONLY PDF; PUBLIC doc is 200 with no-store', async () => {
      const secret = await h.http().get(`/api/v1/handover/documents/${ids.secretDocId}/file`).set(h.auth('a101'));
      expect([403, 404]).toContain(secret.status);
      expect(x.fileBytes(secret).includes(Buffer.from('%PDF-'))).toBe(false);
      const pub = await h.http().get(`/api/v1/handover/documents/${ids.publicDocId}/file`).set(h.auth('a101'));
      expect(pub.status).toBe(200);
      expect(pub.headers['cache-control']).toBe('no-store');
      expect(x.fileBytes(pub).subarray(0, 5).toString('ascii')).toBe('%PDF-');
    });

    it('SECRETARY and TREASURER cannot POST /handover/transfers', async () => {
      const secretary = await h.prisma.user.findUniqueOrThrow({ where: { email: USERS.secretary.email } });
      const successorId = await seed.ensureSuccessor(h, b304);
      const body = { roleTransferred: 'SECRETARY', fromUserId: secretary.id,
        toUserId: successorId, handoverNote: 'F5B illicit transfer' };
      expect((await h.http().post('/api/v1/handover/transfers').set(h.auth('secretary')).send(body)).status).toBe(403);
      expect((await h.http().post('/api/v1/handover/transfers').set(h.auth('treasurer')).send(body)).status).toBe(403);
    });

    it('CHAIRMAN transfer is atomic, revokes refresh, audits immutably, then roles restore', async () => {
      await assertChairmanTransfer();
    });
  });

  describe('4. vendor and AMC isolation', () => {
    it('RESIDENT and GUARD cannot list vendors or expiring AMC', async () => {
      for (const who of ['a101', 'guard'] as const) {
        expect((await h.http().get('/api/v1/vendors').set(h.auth(who))).status, who).toBe(403);
        expect((await h.http().get('/api/v1/vendors/amc/expiring').set(h.auth(who))).status, who).toBe(403);
      }
    });

    it('TREASURER cannot POST /vendors', async () => {
      const before = await h.prisma.vendor.count({ where: { name: 'F5B Intruder Vendor' } });
      const res = await h.http().post('/api/v1/vendors').set(h.auth('treasurer')).send(x.vendorBody());
      expect(res.status).toBe(403);
      expect(await h.prisma.vendor.count({ where: { name: 'F5B Intruder Vendor' } })).toBe(before);
    });
  });

  describe('5. chairman eligible-user picker', () => {
    it('non-chairman roles are 403; chairman list hides guards and contact fields', async () => {
      for (const who of ['secretary', 'treasurer', 'a101', 'guard'] as const) {
        const denied = await h.http().get('/api/v1/handover/eligible-users').set(h.auth(who));
        expect(denied.status, who).toBe(403);
      }
      await x.stampEligibleSentinel(h);
      const res = await h.http().get('/api/v1/handover/eligible-users').set(h.auth('chairman'));
      expect(res.status).toBe(200);
      x.assertEligibleUsers(res.body, await x.eligibleSecrets(h));
    });
  });

  async function assertResidentCannotSeeB304(nocId: string): Promise<void> {
    const bills = await h.http().get(`/api/v1/ledger/bills?flatId=${b304}`).set(h.auth('a101'));
    const nocs = await h.http().get('/api/v1/ledger/nocs').set(h.auth('a101'));
    const mine = await h.http().get('/api/v1/ledger/my-flat').set(h.auth('a101'));
    expect(bills.status).toBe(403);
    expect(nocs.status).toBe(403);
    expect(mine.status).toBe(200);
    const json = JSON.stringify(mine.body);
    expect(json).not.toContain(nocId);
    expect(json).not.toContain(x.NOC_PURPOSE);
    expect(json).not.toContain(b304);
  }

  async function assertChairmanTransfer(): Promise<void> {
    const secretary = await h.prisma.user.findUniqueOrThrow({ where: { email: USERS.secretary.email } });
    const successorId = await seed.ensureSuccessor(h, b304);
    const session = await x.loginCookie(h, USERS.secretary.email);
    const transferred = await h.http().post('/api/v1/handover/transfers').set(h.auth('chairman')).send({
      roleTransferred: 'SECRETARY', fromUserId: secretary.id, toUserId: successorId,
      handoverNote: 'F5B secretary handover',
    });
    expect(transferred.status).toBe(201);
    expect((await h.prisma.user.findUniqueOrThrow({ where: { id: secretary.id } })).role).toBe('RESIDENT');
    expect((await h.prisma.user.findUniqueOrThrow({ where: { id: successorId } })).role).toBe('SECRETARY');
    expect((await h.prisma.refreshToken.count({
      where: { userId: secretary.id, revokedAt: null },
    }))).toBe(0);
    const refresh = await h.http().post('/api/v1/auth/refresh').set('Cookie', session.cookie);
    expect(refresh.status).toBe(401);
    await assertHandoverAudit(secretary.id);
    await seed.restoreSeededRoles(h);
  }

  async function assertHandoverAudit(fromUserId: string): Promise<void> {
    const row = await h.prisma.auditLog.findFirst({
      where: { action: 'COMMITTEE_HANDOVER' }, orderBy: { createdAt: 'desc' },
    });
    expect(row).toBeTruthy();
    expect(JSON.stringify(row?.metadata ?? {})).toContain(fromUserId);
    await expect(h.prisma.$executeRaw`DELETE FROM audit_logs WHERE id = ${row!.id}::uuid`)
      .rejects.toThrow(/immutable/i);
    expect(await h.prisma.auditLog.count({ where: { id: row!.id } })).toBe(1);
  }
});
