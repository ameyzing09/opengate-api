import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bootCommunityApp,
  type CommunityHarness,
} from './community-app.helper.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

describe('Feature 3 e2e — photos, daily help, vehicles (real PostgreSQL)', () => {
  let h: CommunityHarness;
  const plate = `MH99ZZ${Date.now().toString().slice(-4)}`;

  beforeAll(async () => {
    h = await bootCommunityApp();
  }, 120_000);

  afterAll(async () => {
    await h?.prisma.vehicle.deleteMany({ where: { plateNumber: plate } });
    await h?.app.close();
  });

  it('uploads, attaches and serves a photo with flat scoping; bad flat is 400', async () => {
    const bad = await h
      .http()
      .post('/api/v1/gate/photos')
      .set(h.auth('guard'))
      .attach('file', Buffer.from('<html>'), 'x.jpg');
    expect(bad.status).toBe(400);

    const up = await h
      .http()
      .post('/api/v1/gate/photos')
      .set(h.auth('guard'))
      .attach('file', JPEG, 'x.jpg');
    expect(up.status).toBe(201);
    const key = (up.body as { photoObjectKey: string }).photoObjectKey;

    const body = {
      clientIdempotencyKey: randomUUID(),
      flatId: h.flatA101Id,
      entryType: 'VISITOR',
      photoObjectKey: key,
      isOfflineCaptured: false,
      clientCapturedAt: new Date().toISOString(),
    };
    const entry = await h
      .http()
      .post('/api/v1/gate/entries')
      .set(h.auth('guard'))
      .send(body);
    expect(entry.status).toBe(200);
    const dto = entry.body as { id: string; hasPhoto: boolean };
    expect(dto.hasPhoto).toBe(true);
    expect(JSON.stringify(entry.body)).not.toContain(key);

    const own = await h
      .http()
      .get(`/api/v1/gate/entries/${dto.id}/photo`)
      .set(h.auth('a101'));
    expect(own.status).toBe(200);
    expect(own.headers['x-content-type-options']).toBe('nosniff');
    expect(own.headers['cache-control']).toBe('private, max-age=300');
    const other = await h
      .http()
      .get(`/api/v1/gate/entries/${dto.id}/photo`)
      .set(h.auth('b304'));
    expect(other.status).toBe(404);

    const invalid = await h
      .http()
      .post('/api/v1/gate/entries')
      .set(h.auth('guard'))
      .send({
        ...body,
        clientIdempotencyKey: randomUUID(),
        flatId: randomUUID(),
        photoObjectKey: undefined,
      });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({ code: 'INVALID_FLAT' });
  });

  it('daily help: guard view has no PII, check-in toggles idempotently', async () => {
    const created = await h
      .http()
      .post('/api/v1/daily-help')
      .set(h.auth('secretary'))
      .send({
        fullName: 'E2E Cook',
        role: 'COOK',
        phone: '+919811111111',
        flatIds: [h.flatA101Id],
      });
    expect(created.status).toBe(201);
    const staff = created.body as { id: string; pinCode: string };
    expect(staff.pinCode).toMatch(/^\d{6}$/);

    const key = randomUUID();
    const send = () =>
      h
        .http()
        .post('/api/v1/daily-help/check-in-out')
        .set(h.auth('guard'))
        .send({ pinOrQrToken: staff.pinCode, clientIdempotencyKey: key });
    const first = await send();
    const replay = await send();
    expect((first.body as { direction: string }).direction).toBe('IN');
    expect((replay.body as { id: string }).id).toBe(
      (first.body as { id: string }).id,
    );

    const guardList = await h
      .http()
      .get('/api/v1/daily-help')
      .set(h.auth('guard'));
    expect(JSON.stringify(guardList.body)).not.toMatch(
      /pinCode|phone|9811111111|OPENGATE:HELP/,
    );
    const mine = await h
      .http()
      .get('/api/v1/daily-help/my-flat/logs')
      .set(h.auth('a101'));
    expect(mine.status).toBe(200);
    await h.prisma.dailyHelpStaff
      .delete({ where: { id: staff.id } })
      .catch(() => undefined);
  });

  it('vehicles: guard search returns only the privacy-walled fields', async () => {
    const created = await h
      .http()
      .post('/api/v1/vehicles')
      .set(h.auth('a101'))
      .send({ plateNumber: plate.toLowerCase(), vehicleType: 'FOUR_WHEELER' });
    expect(created.status).toBe(201);
    const sticker = await h
      .http()
      .post('/api/v1/vehicles')
      .set(h.auth('a101'))
      .send({
        plateNumber: 'KA01AA0001',
        vehicleType: 'EV',
        stickerNumber: 'X',
      });
    expect(sticker.status).toBe(403);

    const res = await h
      .http()
      .get(`/api/v1/vehicles/search?q=${plate.slice(4, 10)}`)
      .set(h.auth('guard'));
    expect(res.status).toBe(200);
    const items = (res.body as { data: Record<string, unknown>[] }).data;
    expect(items).toHaveLength(1);
    expect(Object.keys(items[0] ?? {}).sort()).toEqual(
      [
        'displayPlate',
        'flatNumber',
        'id',
        'makeModel',
        'stickerNumber',
        'vehicleType',
        'wing',
      ].sort(),
    );
  });
});
