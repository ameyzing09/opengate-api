import { randomUUID } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../../src/common/enums/role.enum.js';
import { OBJECT_STORAGE } from '../../src/common/interfaces/object-storage.interface.js';
import type { IObjectStorage } from '../../src/common/interfaces/object-storage.interface.js';
import { DailyHelpRoleMapper } from '../../src/modules/daily-help/mappers/daily-help-role.mapper.js';
import { GateEntryRoleMapper } from '../../src/modules/gate/mappers/gate-entry-role.mapper.js';
import { VehicleRoleMapper } from '../../src/modules/vehicles/mappers/vehicle-role.mapper.js';
import {
  bootCommunityApp,
  type CommunityHarness,
} from '../community/community-app.helper.js';
import * as x from './feature3-security.helpers.js';

const PLATES = ['MH04SE1234', 'MH04SE5678'];

describe('Feature 3 adversarial security (real PostgreSQL + storage)', () => {
  let h: CommunityHarness;
  let b304: string;
  let a101: string;
  let b304Entry: { id: string; key: string };
  const entryKeys: string[] = [];
  const staffIds: string[] = [];

  const post = (path: string, who: 'guard' | 'secretary' | 'a101' | 'b304', body: object) =>
    h.http().post(path).set(h.auth(who)).send(body);

  beforeAll(async () => {
    h = await bootCommunityApp();
    b304 = await x.flatId(h, 'B', '304');
    a101 = h.flatA101Id;
    await x.seedResidentSentinels(h);
    await h.prisma.vehicle.deleteMany({ where: { plateNumber: { in: PLATES } } });
    const key = await x.uploadPhoto(h, 'PIXELMARKER-B304');
    const body = x.entryBody(b304, key);
    entryKeys.push(body.clientIdempotencyKey as string);
    const res = await post('/api/v1/gate/entries', 'guard', body);
    b304Entry = { id: (res.body as { id: string }).id, key };
  }, 120_000);

  afterAll(async () => {
    if (h) await x.cleanup(h, entryKeys, staffIds, PLATES);
    await h?.app.close();
  });

  describe('1. visitor photo IDOR / path traversal', () => {
    it('A-101 resident cannot read a B-304 photo; error is identical to a missing entry', async () => {
      const res = await h.http().get(`/api/v1/gate/entries/${b304Entry.id}/photo`).set(h.auth('a101'));
      const missing = await h.http().get(`/api/v1/gate/entries/${randomUUID()}/photo`).set(h.auth('a101'));
      expect([403, 404]).toContain(res.status);
      expect(res.status).toBe(missing.status);
      expect(res.headers['content-type']).not.toMatch(/image/);
      expect(res.text).not.toContain('PIXELMARKER');
      expect(JSON.stringify(res.body)).not.toContain('PIXELMARKER');
      const own = await h.http().get(`/api/v1/gate/entries/${b304Entry.id}/photo`).set(h.auth('b304'));
      expect(own.status).toBe(200);
      expect((own.body as Buffer).toString('latin1')).toContain('PIXELMARKER-B304');
    });

    it('rejects traversal / kyc-vault photoObjectKey on /entries and /sync-batch', async () => {
      const storage = h.app.get<IObjectStorage>(OBJECT_STORAGE);
      await storage.putObject('gate-photos', 'kyc-vault/aadhaar.jpg', x.JPEG_HEAD, 'image/jpeg');
      const ok = `gate-photos/2026/01/${randomUUID()}.jpg`;
      const evil = x.evilKeys(ok);
      for (const photoObjectKey of evil) {
        const body = x.entryBody(a101, photoObjectKey);
        entryKeys.push(body.clientIdempotencyKey as string);
        expect((await post('/api/v1/gate/entries', 'guard', body)).status, photoObjectKey).toBe(400);
        const batch = await post('/api/v1/gate/entries/sync-batch', 'guard', { entries: [body] });
        expect(batch.status, photoObjectKey).toBe(400);
      }
      const stored = await h.prisma.gateEntry.count({ where: { clientIdempotencyKey: { in: entryKeys }, photoObjectKey: { not: b304Entry.key } } });
      expect(stored).toBe(0);
    });

    it('no endpoint leaks raw photoObjectKey / storage paths', async () => {
      const key = await x.uploadPhoto(h, 'LEAKCHECK');
      const body = x.entryBody(a101, key);
      entryKeys.push(body.clientIdempotencyKey as string);
      const batchBody = x.entryBody(a101, key);
      entryKeys.push(batchBody.clientIdempotencyKey as string);
      const created = await post('/api/v1/gate/entries', 'guard', body);
      const id = (created.body as { id: string }).id;
      const responses = [
        created,
        await post('/api/v1/gate/entries/sync-batch', 'guard', { entries: [batchBody, body] }),
        await h.http().get('/api/v1/gate/entries/pending').set(h.auth('guard')),
        await h.http().get('/api/v1/gate/entries/pending').set(h.auth('a101')),
        await h.http().patch(`/api/v1/gate/entries/${id}/decision`).set(h.auth('a101')).send({ status: 'APPROVED' }),
      ];
      for (const res of responses) {
        expect(res.status).toBeLessThan(300);
        const json = JSON.stringify(res.body);
        expect(json).not.toMatch(/photoObjectKey|gate-photos\/|kyc-vault|\.jpg/);
        expect(json).not.toContain(key);
      }
    });
  });

  describe('2. daily help privacy wall', () => {
    let pin = '';
    let staffId = '';

    it('guard list + check-in-out leak no staff phone/PIN or resident PII', async () => {
      const created = await post('/api/v1/daily-help', 'secretary', {
        fullName: 'E2E Sec Cook', role: 'COOK', phone: x.STAFF_PHONE, flatIds: [b304],
      });
      expect(created.status).toBe(201);
      ({ id: staffId } = created.body as { id: string });
      pin = (created.body as { pinCode: string }).pinCode;
      staffIds.push(staffId);
      const rules = { keys: x.PII_KEYS, contains: x.PII_VALUES, exact: [pin] };

      const checkIn = await post('/api/v1/daily-help/check-in-out', 'guard', { pinOrQrToken: pin, clientIdempotencyKey: randomUUID() });
      expect(checkIn.status).toBe(200);
      expect(x.findLeaks(checkIn.body, rules)).toEqual([]);
      const list = await h.http().get('/api/v1/daily-help').set(h.auth('guard'));
      expect(list.status).toBe(200);
      expect(JSON.stringify(list.body)).toContain(staffId);
      expect(x.findLeaks(list.body, rules)).toEqual([]);
    });

    it('A-101 resident cannot see B-304-only staff or their logs', async () => {
      const list = await h.http().get('/api/v1/daily-help').set(h.auth('a101'));
      const logs = await h.http().get('/api/v1/daily-help/my-flat/logs').set(h.auth('a101'));
      expect(JSON.stringify(list.body)).not.toContain(staffId);
      expect(JSON.stringify(logs.body)).not.toContain(staffId);
      expect(JSON.stringify([list.body, logs.body])).not.toContain('E2E Sec Cook');
    });

    it('A-101 resident cannot link/unlink staff to B-304 or hijack unrelated staff', async () => {
      const link = await post(`/api/v1/daily-help/${staffId}/flats`, 'a101', { flatId: b304 });
      const unlink = await h.http().delete(`/api/v1/daily-help/${staffId}/flats/${b304}`).set(h.auth('a101'));
      expect([403, 404]).toContain(link.status);
      expect([403, 404]).toContain(unlink.status);
      const hijack = await post(`/api/v1/daily-help/${staffId}/flats`, 'a101', { flatId: a101 });
      expect([403, 404], 'resident linked own flat to staff of another flat').toContain(hijack.status);
      const links = await h.prisma.dailyHelpFlatLink.findMany({ where: { staffId } });
      expect(links.map((l) => l.flatId)).toEqual([b304]);
    });
  });

  describe('3. vehicle directory privacy wall & RBAC', () => {
    let vehicleId = '';

    it('guard search returns only the 7 allowlisted fields', async () => {
      const mine = await post('/api/v1/vehicles', 'b304', { plateNumber: PLATES[0], vehicleType: 'FOUR_WHEELER' });
      expect(mine.status).toBe(201);
      vehicleId = (mine.body as { id: string }).id;
      const res = await h.http().get('/api/v1/vehicles/search?q=1234').set(h.auth('guard'));
      expect(res.status).toBe(200);
      const items = (res.body as { data: Record<string, unknown>[] }).data;
      expect(items.some((v) => v.id === vehicleId)).toBe(true);
      for (const item of items) expect(Object.keys(item).sort()).toEqual(x.VEHICLE_KEYS);
      expect(x.findLeaks(res.body, { keys: x.PII_KEYS, contains: x.PII_VALUES })).toEqual([]);
    });

    it('A-101 resident cannot edit/delete B-304 vehicle, assign stickers, or search society-wide', async () => {
      const patch = await h.http().patch(`/api/v1/vehicles/${vehicleId}`).set(h.auth('a101')).send({ makeModel: 'Hacked' });
      const del = await h.http().delete(`/api/v1/vehicles/${vehicleId}`).set(h.auth('a101'));
      expect([403, 404]).toContain(patch.status);
      expect([403, 404]).toContain(del.status);
      const row = await h.prisma.vehicle.findUnique({ where: { id: vehicleId } });
      expect(row?.makeModel).not.toBe('Hacked');

      const sticker = await post('/api/v1/vehicles', 'a101', { plateNumber: PLATES[1], vehicleType: 'EV', stickerNumber: 'S-1' });
      expect(sticker.status).toBe(403);
      const own = await post('/api/v1/vehicles', 'a101', { plateNumber: PLATES[1], vehicleType: 'EV' });
      expect(own.status).toBe(201);
      const ownId = (own.body as { id: string }).id;
      const upd = await h.http().patch(`/api/v1/vehicles/${ownId}`).set(h.auth('a101')).send({ stickerNumber: 'S-2' });
      expect(upd.status).toBe(403);
      const move = await post('/api/v1/vehicles', 'a101', { plateNumber: 'MH04SE9999', vehicleType: 'EV', flatId: b304 });
      expect(move.status).toBe(403);
      const search = await h.http().get('/api/v1/vehicles/search?q=1234').set(h.auth('a101'));
      expect(search.status).toBe(403);
    });
  });

  describe('4. fail-closed role mapper', () => {
    const bad = ['ADMIN', 'resident', '', ' RESIDENT', undefined, null];

    it.each(bad)('mapForRole(%j) throws ForbiddenException, never resident projection', (role) => {
      expect(() => new x.ProbeMapper().mapForRole(role as unknown as Role, {})).toThrow(ForbiddenException);
    });

    it('concrete mappers fail closed too', () => {
      const unknown = 'TENANT' as unknown as Role;
      for (const m of [new GateEntryRoleMapper(), new VehicleRoleMapper(), new DailyHelpRoleMapper()]) {
        expect(() => m.mapForRole(unknown, {} as never)).toThrow(ForbiddenException);
      }
    });
  });
});
