import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bootCommunityApp,
  HOUR,
  type CommunityHarness,
  type UserKey,
} from '../community/community-app.helper.js';
import {
  expectNoVoterIdentity,
  flatIdOf,
  tagUsersWithPii,
} from './feature2-security.helpers.js';

type PollBody = { id: string; options: { id: string }[] };
type PollItem = Record<string, unknown> & { id: string };

const ALL_KEYS: readonly UserKey[] = [
  'chairman',
  'secretary',
  'treasurer',
  'guard',
  'a101',
  'a101Dad',
  'b304',
];

describe('Feature 2 security — one-flat-one-vote, RBAC, secret ballot (e2e)', () => {
  let h: CommunityHarness;
  let flatA101Id: string;
  let poll: PollBody;
  let sentinels: string[];
  const pollIds: string[] = [];
  const noticeTitle = `sec-e2e emergency ${Date.now()}`;

  const vote = (key: UserKey, optionId: string, pollId = poll.id) =>
    h
      .http()
      .post(`/api/v1/polls/${pollId}/vote`)
      .set(h.auth(key))
      .send({ optionId });

  beforeAll(async () => {
    h = await bootCommunityApp();
    flatA101Id = await flatIdOf(h, 'A-101');
    sentinels = await tagUsersWithPii(h, ALL_KEYS);
    const created = await h
      .http()
      .post('/api/v1/polls')
      .set(h.auth('chairman'))
      .send({
        question: `sec-e2e ballot ${Date.now()}`,
        options: ['Yes', 'No'],
        closesAt: new Date(Date.now() + HOUR).toISOString(),
      });
    expect(created.status).toBe(201);
    poll = created.body as PollBody;
    pollIds.push(poll.id);
  }, 120_000);

  afterAll(async () => {
    await h?.prisma.poll.deleteMany({ where: { id: { in: pollIds } } });
    await h?.prisma.notice.deleteMany({ where: { title: noticeTitle } });
    await h?.app.close();
  });

  it('same-flat burst: exactly one vote wins, the rest get 409, DB keeps 1 row', async () => {
    const [yes, no] = poll.options as [{ id: string }, { id: string }];
    const burst = await Promise.all([
      vote('a101', yes.id),
      vote('a101Dad', no.id),
      vote('a101', no.id),
      vote('a101Dad', yes.id),
      vote('a101', yes.id),
      vote('a101Dad', no.id),
    ]);
    const statuses = burst.map((res) => res.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409, 409]);
    expect(
      await h.prisma.pollVote.count({
        where: { pollId: poll.id, flatId: flatA101Id },
      }),
    ).toBe(1);
    expect((await vote('b304', no.id)).status).toBe(201);
    expect((await vote('b304', yes.id)).status).toBe(409);
  });

  it('RBAC: guards locked out of polls; residents cannot publish', async () => {
    const pollBody = {
      question: 'rbac probe',
      options: ['A', 'B'],
      closesAt: new Date(Date.now() + HOUR).toISOString(),
    };
    const optionId = poll.options[0]?.id ?? '';
    const server = () => h.http();
    const guard = h.auth('guard');
    expect((await server().get('/api/v1/polls').set(guard)).status).toBe(403);
    expect(
      (await server().post('/api/v1/polls').set(guard).send(pollBody)).status,
    ).toBe(403);
    expect((await vote('guard', optionId)).status).toBe(403);

    for (const key of ['a101', 'treasurer'] as const) {
      const res = await server()
        .post('/api/v1/polls')
        .set(h.auth(key))
        .send(pollBody);
      expect(res.status, `${key} POST /polls`).toBe(403);
    }
    const residentNotice = await server()
      .post('/api/v1/notices')
      .set(h.auth('a101'))
      .send({ title: noticeTitle, body: 'x', category: 'GENERAL' });
    expect(residentNotice.status).toBe(403);
  });

  it('SECRETARY cannot publish EMERGENCY notices (no row persisted)', async () => {
    const res = await h
      .http()
      .post('/api/v1/notices')
      .set(h.auth('secretary'))
      .send({ title: noticeTitle, body: 'Fake fire', category: 'EMERGENCY' });
    expect(res.status).toBe(403);
    expect(await h.prisma.notice.count({ where: { title: noticeTitle } })).toBe(
      0,
    );
  });

  it('GET /polls never leaks voter ids, names, emails or phones', async () => {
    expect(
      await h.prisma.pollVote.count({ where: { pollId: poll.id } }),
    ).toBeGreaterThanOrEqual(2);
    for (const key of ALL_KEYS.filter((k) => k !== 'guard')) {
      const res = await h
        .http()
        .get('/api/v1/polls?limit=50')
        .set(h.auth(key));
      expect(res.status).toBe(200);
      expectNoVoterIdentity(`GET /polls as ${key}`, res.body, sentinels);
      const items = (res.body as { items: PollItem[] }).items;
      const mine = items.find((item) => item.id === poll.id);
      expect(mine?.totalVotes).toBe(2);
    }
  });

  it('ballot choice is visible only to the voting flat, never in audit logs', async () => {
    const seenBy = async (key: UserKey): Promise<unknown> => {
      const res = await h
        .http()
        .get('/api/v1/polls?limit=50')
        .set(h.auth(key));
      const items = (res.body as { items: PollItem[] }).items;
      return items.find((item) => item.id === poll.id)?.myFlatVotedOptionId;
    };
    expect(await seenBy('b304')).toBe(poll.options[1]?.id);
    expect(await seenBy('secretary')).toBeNull();
    expect(await seenBy('treasurer')).toBeNull();

    const audit = await h
      .http()
      .get('/api/v1/audit-logs?action=POLL_VOTED&limit=50')
      .set(h.auth('chairman'));
    expect(audit.status).toBe(200);
    const json = JSON.stringify(audit.body);
    expect(json).toContain(poll.id);
    for (const option of poll.options) {
      expect(json).not.toContain(option.id);
    }
  });
});
