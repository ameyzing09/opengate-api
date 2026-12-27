import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootCommunityApp, type CommunityHarness } from '../community/community-app.helper.js';
import * as x from './feature4-security.helpers.js';

describe('Feature 4 adversarial security (real PostgreSQL)', () => {
  let h: CommunityHarness;
  let amenityId = '';
  let raceAmenityId = '';
  let a101BookingId = '';
  let b304TicketId = '';
  let issueToken = '';
  const amenityIds: string[] = [];
  const ticketIds: string[] = [];
  const date = x.futureIstDate(2);

  const send = (who: 'guard' | 'secretary' | 'a101' | 'b304', call: x.HttpCall) => {
    const req = h.http()[call.method](call.path).set(h.auth(who));
    return call.body ? req.send(call.body) : req;
  };

  beforeAll(async () => {
    h = await bootCommunityApp();
    await x.seedResidentSentinels(h);
    const created = await h.http().post('/api/v1/amenities').set(h.auth('secretary'))
      .send(x.amenityBody(`E2E-F4-CAL-${Date.now()}`));
    amenityId = (created.body as { id: string }).id;
    amenityIds.push(amenityId);
    const race = await h.http().post('/api/v1/amenities').set(h.auth('secretary'))
      .send(x.amenityBody(`E2E-F4-RACE-${Date.now()}`));
    raceAmenityId = (race.body as { id: string }).id;
    amenityIds.push(raceAmenityId);
  }, 120_000);

  afterAll(async () => {
    if (h) await x.cleanupFeature4(h, amenityIds, ticketIds);
    await h?.app.close();
  });

  describe('1. concurrent double-booking race (EXCLUDE gist)', () => {
    it('lets exactly one overlapping booking win, then releases the slot on cancel', async () => {
      const windows = [x.istWindow(date, 10, 12), x.istWindow(date, 11, 13)];
      const actors = ['a101', 'b304', 'a101', 'b304', 'a101', 'b304'] as const;
      const results = await Promise.all(actors.map((who, i) =>
        h.http().post(`/api/v1/amenities/${raceAmenityId}/bookings`).set(h.auth(who))
          .send({ ...windows[i % 2], purpose: `race-${i}` })));
      const wins = results.filter((r) => r.status === 201);
      const losses = results.filter((r) => r.status === 409);
      expect(wins).toHaveLength(1);
      expect(losses).toHaveLength(5);
      for (const loss of losses) expect((loss.body as { code: string }).code).toBe('BOOKING_SLOT_CONFLICT');
      const winner = wins[0];
      if (!winner) throw new Error('expected one 201 winner');
      const winId = (winner.body as { id: string }).id;
      const owner = actors[results.indexOf(winner)];
      if (!owner) throw new Error('winner actor missing');
      const confirmed = await h.prisma.amenityBooking.count({
        where: { amenityId: raceAmenityId, status: 'CONFIRMED' },
      });
      expect(confirmed).toBe(1);
      expect((await h.http().patch(`/api/v1/amenities/bookings/${winId}/cancel`).set(h.auth(owner)).send({})).status).toBe(200);
      const slot = winner.body as { startsAt: string; endsAt: string };
      const retry = await h.http().post(`/api/v1/amenities/${raceAmenityId}/bookings`).set(h.auth('a101'))
        .send({ startsAt: slot.startsAt, endsAt: slot.endsAt, purpose: 'after-cancel' });
      expect(retry.status).toBe(201);
    });
  });

  describe('2. amenity calendar privacy wall & cross-flat IDOR', () => {
    it('B-304 calendar hides A-101 identity, purpose, wing and flat', async () => {
      const booked = await h.http().post(`/api/v1/amenities/${amenityId}/bookings`).set(h.auth('a101'))
        .send({ ...x.istWindow(date, 10, 12), purpose: x.A101_PURPOSE });
      expect(booked.status).toBe(201);
      a101BookingId = (booked.body as { id: string }).id;
      const cal = await h.http().get(`/api/v1/amenities/${amenityId}/bookings?date=${date}`).set(h.auth('b304'));
      expect(cal.status).toBe(200);
      expect(JSON.stringify(cal.body)).toContain(a101BookingId);
      expect(x.calendarLeaks(cal.body, [x.A101_PURPOSE, x.A101_NAME, x.A101_PHONE, 'A-101', '7700011122'])).toEqual([]);
    });

    it('B-304 cannot cancel A-101 booking; row stays CONFIRMED', async () => {
      const res = await h.http().patch(`/api/v1/amenities/bookings/${a101BookingId}/cancel`).set(h.auth('b304')).send({});
      expect([403, 404]).toContain(res.status);
      const row = await h.prisma.amenityBooking.findUniqueOrThrow({ where: { id: a101BookingId } });
      expect(row.status).toBe('CONFIRMED');
    });
  });

  describe('3. helpdesk IDOR, photo traversal, key leaks & RBAC', () => {
    it('A-101 cannot view, cancel or rate B-304 ticket; photo returns zero image bytes', async () => {
      const up = await x.uploadHelpdeskPhoto(h, 'b304', x.ISSUE_MARK);
      expect(up.status).toBe(201);
      issueToken = up.token;
      const created = await h.http().post('/api/v1/helpdesk/tickets').set(h.auth('b304')).send(x.ticketBody(issueToken));
      expect(created.status).toBe(201);
      b304TicketId = (created.body as { id: string }).id;
      ticketIds.push(b304TicketId);
      const photo = await h.http().get(`/api/v1/helpdesk/tickets/${b304TicketId}/photos/issue`).set(h.auth('a101'));
      expect([403, 404]).toContain(photo.status);
      expect(photo.headers['content-type']).not.toMatch(/image/);
      expect(photo.text).not.toContain(x.ISSUE_MARK);
      expect(Buffer.isBuffer(photo.body) ? photo.body.length : 0).toBe(0);
      const own = await h.http().get(`/api/v1/helpdesk/tickets/${b304TicketId}/photos/issue`).set(h.auth('b304'));
      expect(own.status).toBe(200);
      expect((own.body as Buffer).toString('latin1')).toContain(x.ISSUE_MARK);
      expect(x.photoKeyLeaks(created.body)).toEqual([]);
      expect(JSON.stringify(created.body)).not.toContain(issueToken);
      const cancel = await h.http().patch(`/api/v1/helpdesk/tickets/${b304TicketId}/cancel`).set(h.auth('a101'));
      const rate = await h.http().post(`/api/v1/helpdesk/tickets/${b304TicketId}/rating`).set(h.auth('a101')).send({ rating: 5 });
      expect([403, 404]).toContain(cancel.status);
      expect([403, 404]).toContain(rate.status);
      expect((await h.prisma.helpdeskTicket.findUniqueOrThrow({ where: { id: b304TicketId } })).status).toBe('OPEN');
    });

    it('rejects crafted issuePhotoKey values and never leaks storage paths in JSON', async () => {
      expect(issueToken).toMatch(/^helpdesk-photos\//);
      for (const issuePhotoKey of ['../kyc-vault/secret.pdf', 'gate-photos/foo.jpg']) {
        const res = await h.http().post('/api/v1/helpdesk/tickets').set(h.auth('a101')).send(x.ticketBody(issuePhotoKey));
        expect(res.status, issuePhotoKey).toBe(400);
      }
      const listed = await h.http().get('/api/v1/helpdesk/tickets').set(h.auth('b304'));
      const created = await h.http().get('/api/v1/helpdesk/tickets').set(h.auth('secretary'));
      for (const res of [listed, created]) {
        expect(res.status).toBe(200);
        expect(x.photoKeyLeaks(res.body)).toEqual([]);
        expect(JSON.stringify(res.body)).not.toContain(issueToken);
      }
    });

    it('GUARD is 403 on every Helpdesk and Amenity endpoint', async () => {
      const calls = [...x.helpdeskEndpoints(b304TicketId), ...x.amenityEndpoints(amenityId, a101BookingId, date)];
      for (const call of calls) expect((await send('guard', call)).status, `${call.method} ${call.path}`).toBe(403);
    });

    it('RESIDENT is 403 on assign, status, and POST/PATCH amenities', async () => {
      const forbidden: x.HttpCall[] = [
        { method: 'patch', path: `/api/v1/helpdesk/tickets/${b304TicketId}/assign`, body: { assignedToName: 'X' } },
        { method: 'patch', path: `/api/v1/helpdesk/tickets/${b304TicketId}/status`, body: { status: 'RESOLVED', resolutionNote: 'nope' } },
        { method: 'post', path: '/api/v1/amenities', body: x.amenityBody(`Res Hall ${Date.now()}`) },
        { method: 'patch', path: `/api/v1/amenities/${amenityId}`, body: { location: 'Nope' } },
      ];
      for (const call of forbidden) expect((await send('a101', call)).status, call.path).toBe(403);
    });

    it('RESOLVED requires resolutionNote via HelpdeskLifecycleService', async () => {
      await h.http().patch(`/api/v1/helpdesk/tickets/${b304TicketId}/assign`).set(h.auth('secretary')).send({ assignedToName: 'Plumber' });
      const sneak = await h.http().patch(`/api/v1/helpdesk/tickets/${b304TicketId}/status`).set(h.auth('secretary'))
        .send({ status: 'RESOLVED' });
      expect(sneak.status).toBe(400);
      expect((sneak.body as { code: string }).code).toBe('RESOLUTION_NOTE_REQUIRED');
      expect((await h.prisma.helpdeskTicket.findUniqueOrThrow({ where: { id: b304TicketId } })).status).not.toBe('RESOLVED');
    });
  });
});
