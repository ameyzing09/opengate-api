import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bootCommunityApp,
  type CommunityHarness,
} from './community-app.helper.js';

type NoticeItem = Record<string, unknown> & { id: string };

describe('Feature 2 e2e — notices & audit viewer (real PostgreSQL)', () => {
  let h: CommunityHarness;
  const noticeIds: string[] = [];

  beforeAll(async () => {
    h = await bootCommunityApp();
  }, 120_000);

  afterAll(async () => {
    await h?.prisma.notice.deleteMany({ where: { id: { in: noticeIds } } });
    await h?.app.close();
  });

  it('enforces EMERGENCY=Chairman, idempotent read and role-based breakdown', async () => {
    const payload = {
      title: 'e2e emergency',
      body: 'Fire drill',
      category: 'EMERGENCY',
    };
    const post = (key: 'secretary' | 'a101' | 'chairman') =>
      h.http().post('/api/v1/notices').set(h.auth(key)).send(payload);
    expect((await post('secretary')).status).toBe(403);
    expect((await post('a101')).status).toBe(403);
    const created = await post('chairman');
    expect(created.status).toBe(201);
    const id = (created.body as { id: string }).id;
    noticeIds.push(id);

    for (let i = 0; i < 2; i += 1) {
      const read = await h
        .http()
        .post(`/api/v1/notices/${id}/read`)
        .set(h.auth('a101'));
      expect(read.status).toBe(200);
    }
    expect(
      await h.prisma.noticeReadReceipt.count({ where: { noticeId: id } }),
    ).toBe(1);

    const listAs = async (
      key: 'guard' | 'treasurer' | 'a101',
    ): Promise<NoticeItem> => {
      const res = await h
        .http()
        .get('/api/v1/notices?limit=50')
        .set(h.auth(key));
      const items = (res.body as { items: NoticeItem[] }).items;
      return items.find((n) => n.id === id) ?? { id: 'missing' };
    };
    const asGuard = await listAs('guard');
    expect(asGuard.hasRead).toBe(false);
    expect('readCount' in asGuard || 'totalFlats' in asGuard).toBe(false);
    const asTreasurer = await listAs('treasurer');
    expect(asTreasurer.readCount).toBe(1);
    expect(asTreasurer.totalFlats).toBeGreaterThanOrEqual(3);
    expect((await listAs('a101')).hasRead).toBe(true);
    expect(
      (await h.http().get('/api/v1/notices?limit=51').set(h.auth('a101')))
        .status,
    ).toBe(400);
  });

  it('audit viewer is Chairman-only and exposes no write routes', async () => {
    const ok = await h
      .http()
      .get('/api/v1/audit-logs?action=NOTICE_CREATED&limit=50')
      .set(h.auth('chairman'));
    expect(ok.status).toBe(200);
    const items = (ok.body as { items: { action: string }[] }).items;
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.action === 'NOTICE_CREATED')).toBe(true);
    for (const key of ['secretary', 'treasurer', 'a101', 'guard'] as const) {
      expect(
        (await h.http().get('/api/v1/audit-logs').set(h.auth(key))).status,
      ).toBe(403);
    }
    for (const method of ['post', 'patch', 'delete'] as const) {
      const res = await h
        .http()
        [method]('/api/v1/audit-logs')
        .set(h.auth('chairman'));
      expect(res.status).toBe(404);
    }
  });
});
