import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bootCommunityApp,
  type CommunityHarness,
  USERS,
} from '../community/community-app.helper.js';
import * as x from './feature5a-security.helpers.js';

describe('Feature 5A adversarial security (real PostgreSQL + storage)', () => {
  let h: CommunityHarness;
  let a101 = '';
  let b304 = '';
  let a101DocId = '';
  let a101LeaseId = '';
  let memberId = '';
  let petId = '';
  let contactId = '';

  beforeAll(async () => {
    h = await bootCommunityApp();
    a101 = h.flatA101Id;
    b304 = await x.flatId(h, 'B', '304');
    const seeded = await x.seedA101Directory(h, a101);
    expect([seeded.memberStatus, seeded.petStatus, seeded.contactStatus]).toEqual([
      201, 201, 201,
    ]);
    memberId = seeded.memberId;
    petId = seeded.petId;
    contactId = seeded.contactId;
    const lease = await h.http().post('/api/v1/kyc/leases').set(h.auth('secretary'))
      .send(x.leaseBody(a101, '2026-01-01', '2026-12-31'));
    expect(lease.status).toBe(201);
    a101LeaseId = (lease.body as { id: string }).id;
    const up = await x.uploadKyc(h, 'a101', { tenantLeaseId: a101LeaseId });
    expect(up.status).toBe(201);
    a101DocId = (up.body as { id: string }).id;
  }, 120_000);

  afterAll(async () => {
    if (h) await x.cleanupFeature5a(h, a101, b304);
    await h?.app.close();
  });

  describe('1. strict RBAC & privacy wall', () => {
    it('GUARD and TREASURER are 403 on directory and KYC reads', async () => {
      for (const who of ['guard', 'treasurer'] as const) {
        for (const call of x.rbacCalls(a101, a101DocId)) {
          const res = await h.http()[call.method](call.path).set(h.auth(who));
          expect(res.status, `${who} ${call.path}`).toBe(403);
        }
      }
    });

    it('RESIDENT is 403 on lease expiry alerts and the flats directory', async () => {
      expect((await h.http().get('/api/v1/kyc/leases/expiring').set(h.auth('b304'))).status).toBe(403);
      expect((await h.http().get('/api/v1/directory/flats').set(h.auth('b304'))).status).toBe(403);
    });
  });

  describe('2. cross-flat IDOR & storage isolation', () => {
    it('B-304 cannot read, add, or delete A-101 members, pets, or contacts', async () => {
      const read = await h.http().get(`/api/v1/directory/flats/${a101}`).set(h.auth('b304'));
      expect([403, 404]).toContain(read.status);
      expect(JSON.stringify(read.body)).not.toContain(x.A101_MEMBER);
      const addMember = await h.http().post(`/api/v1/directory/flats/${a101}/members`)
        .set(h.auth('b304')).send({ fullName: 'Intruder', relation: 'OTHER' });
      const addPet = await h.http().post(`/api/v1/directory/flats/${a101}/pets`)
        .set(h.auth('b304')).send({ name: 'Hack', species: 'CAT' });
      const addContact = await h.http().post(`/api/v1/directory/flats/${a101}/emergency-contacts`)
        .set(h.auth('b304')).send({ contactName: 'X', relation: 'Y', phone: '+919700019999' });
      const delMember = await h.http().delete(`/api/v1/directory/flats/${a101}/members/${memberId}`).set(h.auth('b304'));
      const delPet = await h.http().delete(`/api/v1/directory/flats/${a101}/pets/${petId}`).set(h.auth('b304'));
      const delContact = await h.http()
        .delete(`/api/v1/directory/flats/${a101}/emergency-contacts/${contactId}`).set(h.auth('b304'));
      for (const res of [addMember, addPet, addContact, delMember, delPet, delContact]) {
        expect([403, 404]).toContain(res.status);
      }
      expect(await h.prisma.flatMember.count({ where: { id: memberId } })).toBe(1);
      expect(await h.prisma.flatPet.count({ where: { id: petId } })).toBe(1);
      expect(await h.prisma.flatEmergencyContact.count({ where: { id: contactId } })).toBe(1);
    });

    it('B-304 cannot list, upload, or stream A-101 leases or KYC files', async () => {
      const leases = await h.http().get(`/api/v1/kyc/leases?flatId=${a101}`).set(h.auth('b304'));
      const docs = await h.http().get(`/api/v1/kyc/documents?flatId=${a101}`).set(h.auth('b304'));
      for (const res of [leases, docs]) {
        expect([403, 404]).toContain(res.status);
        expect(JSON.stringify(res.body)).not.toContain(a101LeaseId);
        expect(JSON.stringify(res.body)).not.toContain(a101DocId);
        expect(JSON.stringify(res.body)).not.toContain(x.A101_TENANT);
      }
      const created = await h.http().post('/api/v1/kyc/leases').set(h.auth('b304'))
        .send(x.leaseBody(a101, '2026-02-01', '2026-11-30'));
      expect([403, 404]).toContain(created.status);
      const uploaded = await x.uploadKyc(h, 'b304', { flatId: a101 });
      expect([403, 404]).toContain(uploaded.status);
      const streamed = await h.http().get(`/api/v1/kyc/documents/${a101DocId}/file`).set(h.auth('b304'));
      expect([403, 404]).toContain(streamed.status);
      expect(streamed.headers['content-type']).not.toMatch(/pdf|image/);
      expect(x.fileBytes(streamed).includes(Buffer.from('%PDF-'))).toBe(false);
    });

    it('JSON never leaks storageKey or vault paths; crafted keys are 400', async () => {
      const payloads = [
        await h.http().get('/api/v1/directory/my-flat').set(h.auth('a101')),
        await h.http().get(`/api/v1/directory/flats/${a101}`).set(h.auth('secretary')),
        await h.http().get('/api/v1/kyc/leases').set(h.auth('secretary')),
        await h.http().get('/api/v1/kyc/documents').set(h.auth('secretary')),
        await h.http().get('/api/v1/kyc/documents').set(h.auth('a101')),
      ];
      for (const res of payloads) {
        expect(res.status).toBe(200);
        expect(x.storageLeaks(res.body)).toEqual([]);
      }
      for (const key of x.EVIL_KEYS) {
        const traversal = await h.http()
          .get(`/api/v1/kyc/documents/${encodeURIComponent(key)}/file`)
          .set(h.auth('secretary'));
        expect(traversal.status, key).toBe(400);
        const injected = await x.uploadKyc(h, 'a101', { storageKey: key });
        expect(injected.status, key).toBe(400);
      }
    });
  });

  describe('3. mandatory immutable audit trail for KYC reads', () => {
    it('Secretary stream writes KYC_DOCUMENT_VIEWED without phones or storage keys', async () => {
      const streamed = await h.http()
        .get(`/api/v1/kyc/documents/${a101DocId}/file`)
        .set(h.auth('secretary'));
      expect(streamed.status).toBe(200);
      expect(streamed.headers['cache-control']).toBe('no-store');
      expect(x.fileBytes(streamed).subarray(0, 5).toString('ascii')).toBe('%PDF-');
      const secretary = await h.prisma.user.findUniqueOrThrow({
        where: { email: USERS.secretary.email },
      });
      const row = await h.prisma.auditLog.findFirst({
        where: { action: 'KYC_DOCUMENT_VIEWED', actorId: secretary.id },
        orderBy: { createdAt: 'desc' },
      });
      expect(row).toBeTruthy();
      const meta = JSON.stringify(row?.metadata ?? {});
      expect(row?.actorId).toBe(secretary.id);
      expect(meta).toContain(a101);
      expect(meta).toContain(a101DocId);
      expect(meta).not.toMatch(/\+91\d{10}/);
      expect(meta).not.toContain(x.A101_TENANT_PHONE);
      expect(meta).not.toContain('storageKey');
      expect(meta).not.toContain('kyc-vault/');
      const viewed = await h.http()
        .get('/api/v1/audit-logs?action=KYC_DOCUMENT_VIEWED&limit=50')
        .set(h.auth('chairman'));
      expect(viewed.status).toBe(200);
      await expect(
        h.prisma.$executeRaw`DELETE FROM audit_logs WHERE id = ${row!.id}::uuid`,
      ).rejects.toThrow(/immutable/i);
      expect(await h.prisma.auditLog.count({ where: { id: row!.id } })).toBe(1);
    });
  });

  describe('4. DB invariant: lease window', () => {
    it('rejects leaseEndDate <= leaseStartDate and writes no corrupt row', async () => {
      const before = await h.prisma.tenantLease.count({ where: { flatId: a101 } });
      for (const [start, end] of [
        ['2026-06-01', '2026-06-01'],
        ['2026-06-10', '2026-06-01'],
      ] as const) {
        const res = await h.http().post('/api/v1/kyc/leases').set(h.auth('secretary'))
          .send(x.leaseBody(a101, start, end));
        expect(res.status, `${start}..${end}`).toBe(400);
      }
      expect(await h.prisma.tenantLease.count({ where: { flatId: a101 } })).toBe(before);
      const secretary = await h.prisma.user.findUniqueOrThrow({
        where: { email: USERS.secretary.email },
      });
      await expect(
        h.prisma.tenantLease.create({
          data: {
            flatId: a101,
            tenantFullName: 'CorruptWindow',
            tenantPhone: '+919700010199',
            leaseStartDate: new Date('2026-06-01T00:00:00.000Z'),
            leaseEndDate: new Date('2026-06-01T00:00:00.000Z'),
            createdByUserId: secretary.id,
          },
        }),
      ).rejects.toThrow();
      expect(
        await h.prisma.tenantLease.count({
          where: { tenantFullName: 'CorruptWindow' },
        }),
      ).toBe(0);
    });
  });
});
