import { describe, expect, it, vi } from 'vitest';
import { DevicePlatform } from '@prisma/client';
import { Role } from '../../common/enums/role.enum.js';
import type { INotificationDispatcher } from '../../common/interfaces/notification.interface.js';
import { GatePushNotifier } from './gate-push.notifier.js';
import { NotificationsService } from './notifications.service.js';
import type { NotificationsRepository } from './notifications.repository.js';
import { serializePushPayload } from './push-payload.serializer.js';

const resident = {
  id: 'res-1',
  role: Role.RESIDENT,
  flatId: 'flat-1',
  displayName: 'R',
  preferredLocale: 'en',
};

describe('NotificationsService', () => {
  it('upserts the caller device and revokes only that caller token', async () => {
    const upsertDevice = vi.fn().mockResolvedValue({
      id: 'd1',
      platform: DevicePlatform.ANDROID,
      deviceLabel: 'Pixel',
      appRole: Role.RESIDENT,
      lastSeenAt: new Date('2026-12-30T00:00:00.000Z'),
      revokedAt: null,
    });
    const revokeOwnDevice = vi.fn().mockResolvedValue(undefined);
    const service = new NotificationsService({
      upsertDevice,
      revokeOwnDevice,
    } as unknown as NotificationsRepository);

    const dto = await service.register(resident, {
      platform: DevicePlatform.ANDROID,
      pushToken: 'tok-1',
      deviceLabel: 'Pixel',
    });
    expect(dto.id).toBe('d1');
    expect(JSON.stringify(dto)).not.toContain('tok-1');
    expect(upsertDevice).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'res-1', appRole: Role.RESIDENT }),
    );

    await expect(
      service.revoke(resident, { pushToken: 'tok-1' }),
    ).resolves.toEqual({ ok: true });
    expect(revokeOwnDevice).toHaveBeenCalledWith('res-1', 'tok-1');
  });
});

describe('Zero-PII push payload', () => {
  it('keeps allowlisted keys and rejects PII fields', () => {
    expect(
      serializePushPayload({
        type: 'GATE_ALERT',
        entryId: 'e1',
        category: 'VISITOR',
        societyCode: 'opengate',
      }),
    ).toEqual({
      type: 'GATE_ALERT',
      entryId: 'e1',
      category: 'VISITOR',
      societyCode: 'opengate',
    });
    expect(() =>
      serializePushPayload({
        type: 'GATE_ALERT',
        visitorName: 'Ada',
      }),
    ).toThrow(/forbidden PII/);
    expect(() =>
      serializePushPayload({ type: 'GATE_ALERT', phone: '+91' }),
    ).toThrow(/forbidden PII/);
    expect(() =>
      serializePushPayload({ type: 'GATE_ALERT', note: 'secret' }),
    ).toThrow(/forbidden PII/);
  });
});

describe('Gate push hooks', () => {
  it('enqueues GATE_ALERT and GATE_ALERT_RESOLVED without PII', async () => {
    const enqueuePush = vi.fn().mockResolvedValue(undefined);
    const dispatcher = { enqueuePush } as unknown as INotificationDispatcher;
    const repository = {
      listUserIdsByFlat: vi.fn().mockResolvedValue(['u1', 'u2']),
    } as unknown as NotificationsRepository;
    const notifier = new GatePushNotifier(repository, dispatcher);

    await notifier.notifyPending('flat-1', 'entry-1', 'VISITOR');
    await notifier.notifyResolved('flat-1', 'entry-1', 'u1');

    const first = enqueuePush.mock.calls[0]?.[0] as {
      type: string;
      userIds: string[];
      data: { type: string; entryId: string; category: string };
    };
    const second = enqueuePush.mock.calls[1]?.[0] as {
      type: string;
      excludeUserId: string;
      data: { type: string; entryId: string };
    };
    expect(first.type).toBe('GATE_ALERT');
    expect(first.userIds).toEqual(['u1', 'u2']);
    expect(first.data).toMatchObject({
      type: 'GATE_ALERT',
      entryId: 'entry-1',
      category: 'VISITOR',
    });
    expect(second.type).toBe('GATE_ALERT_RESOLVED');
    expect(second.excludeUserId).toBe('u1');
    expect(second.data).toMatchObject({
      type: 'GATE_ALERT_RESOLVED',
      entryId: 'entry-1',
    });
    const payload = JSON.stringify(enqueuePush.mock.calls);
    expect(payload).not.toMatch(/visitorName|phone|email|photoObjectKey|note/);
  });
});
