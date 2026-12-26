import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bootCommunityApp,
  HOUR,
  type CommunityHarness,
} from './community-app.helper.js';

describe('Feature 2 e2e — polls & guest passes (real PostgreSQL)', () => {
  let h: CommunityHarness;
  const pollIds: string[] = [];

  beforeAll(async () => {
    h = await bootCommunityApp();
  }, 120_000);

  afterAll(async () => {
    await h?.prisma.poll.deleteMany({ where: { id: { in: pollIds } } });
    await h?.app.close();
  });

  it('allows exactly one of two concurrent family votes (DB unique constraint)', async () => {
    const created = await h
      .http()
      .post('/api/v1/polls')
      .set(h.auth('chairman'))
      .send({
        question: `e2e concurrency ${Date.now()}`,
        options: ['Yes', 'No'],
        closesAt: new Date(Date.now() + HOUR).toISOString(),
      });
    expect(created.status).toBe(201);
    const poll = created.body as { id: string; options: { id: string }[] };
    pollIds.push(poll.id);
    const [yes, no] = poll.options as [{ id: string }, { id: string }];
    const vote = (key: 'a101' | 'a101Dad' | 'b304', optionId: string) =>
      h
        .http()
        .post(`/api/v1/polls/${poll.id}/vote`)
        .set(h.auth(key))
        .send({ optionId });

    const [first, second] = await Promise.all([
      vote('a101', yes.id),
      vote('a101Dad', no.id),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
    expect(
      await h.prisma.pollVote.count({
        where: { pollId: poll.id, flatId: h.flatA101Id },
      }),
    ).toBe(1);
    expect((await vote('b304', no.id)).status).toBe(201);

    const list = await h.http().get('/api/v1/polls').set(h.auth('b304'));
    const items = (list.body as { items: Record<string, unknown>[] }).items;
    const mine = items.find((p) => p.id === poll.id);
    expect(mine?.totalVotes).toBe(2);
    expect(mine?.myFlatVotedOptionId).toBe(no.id);
    expect(JSON.stringify(mine)).not.toMatch(/votedBy|userId|email/i);
    expect(first.body).toHaveProperty('version');
  });

  it('rejects guards / committee voting and unauthenticated reads', async () => {
    const id = pollIds[0] ?? '';
    const optionId = '00000000-0000-4000-8000-000000000000';
    for (const key of ['guard', 'chairman'] as const) {
      const res = await h
        .http()
        .post(`/api/v1/polls/${id}/vote`)
        .set(h.auth(key))
        .send({ optionId });
      expect(res.status).toBe(403);
    }
    expect(
      (await h.http().get('/api/v1/polls').set(h.auth('guard'))).status,
    ).toBe(403);
    expect((await h.http().get('/api/v1/polls')).status).toBe(401);
  });

  it('creates, lists and revokes guest passes only within the caller flat', async () => {
    const from = Date.now() + HOUR;
    const window = (hours: number) => ({
      guestName: 'E2E Guest',
      validFrom: new Date(from).toISOString(),
      validUntil: new Date(from + hours * HOUR).toISOString(),
    });
    const created = await h
      .http()
      .post('/api/v1/gate/passes')
      .set(h.auth('a101'))
      .send(window(4));
    expect(created.status).toBe(201);
    const pass = created.body as {
      id: string;
      otpCode: string;
      qrPayload: string;
    };
    expect(pass.qrPayload).toBe(
      `OPENGATE:PASS:${h.flatA101Id}:${pass.otpCode}`,
    );
    expect(
      (
        await h
          .http()
          .post('/api/v1/gate/passes')
          .set(h.auth('a101'))
          .send(window(73))
      ).status,
    ).toBe(400);

    const otherList = await h
      .http()
      .get('/api/v1/gate/passes')
      .set(h.auth('b304'));
    expect(JSON.stringify(otherList.body)).not.toContain(pass.id);
    const crossFlat = await h
      .http()
      .delete(`/api/v1/gate/passes/${pass.id}`)
      .set(h.auth('b304'));
    expect(crossFlat.status).toBe(404);
    expect(
      (await h.http().get('/api/v1/gate/passes').set(h.auth('guard'))).status,
    ).toBe(403);

    const revoked = await h
      .http()
      .delete(`/api/v1/gate/passes/${pass.id}`)
      .set(h.auth('a101Dad'));
    expect(revoked.status).toBe(200);
    expect((revoked.body as { status: string }).status).toBe('REVOKED');
    const again = await h
      .http()
      .delete(`/api/v1/gate/passes/${pass.id}`)
      .set(h.auth('a101'));
    expect(again.status).toBe(409);
  });
});
