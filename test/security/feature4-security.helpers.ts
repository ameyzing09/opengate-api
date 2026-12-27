import { randomUUID } from 'node:crypto';
import type { CommunityHarness, UserKey } from '../community/community-app.helper.js';

export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
export const A101_PHONE = '+917700011122';
export const B304_PHONE = '+917700033344';
export const A101_NAME = 'Aanya Sentinelkapoor';
export const B304_NAME = 'Bhavesh Sentinelrao';
export const A101_PURPOSE = 'SENTINEL-A101-PURPOSE-XQ';
export const ISSUE_MARK = 'PIXELMARKER-B304-ISSUE';

export type Json = Record<string, unknown>;
export type HttpCall = {
  method: 'get' | 'post' | 'patch';
  path: string;
  body?: object;
};

export async function seedResidentSentinels(h: CommunityHarness) {
  const set = (email: string, phone: string, displayName: string) =>
    h.prisma.user.update({ where: { email }, data: { phone, displayName } });
  await set('e2e-a101-mom@opengate.local', A101_PHONE, A101_NAME);
  await set('e2e-b304@opengate.local', B304_PHONE, B304_NAME);
}

export async function restoreResidents(h: CommunityHarness) {
  for (const email of ['e2e-a101-mom@opengate.local', 'e2e-b304@opengate.local']) {
    await h.prisma.user.update({
      where: { email },
      data: { phone: null, displayName: email },
    });
  }
}

export function futureIstDate(daysAhead = 2): string {
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  ist.setUTCDate(ist.getUTCDate() + daysAhead);
  return ist.toISOString().slice(0, 10);
}

export function istWindow(date: string, startH: number, endH: number) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    startsAt: new Date(`${date}T${pad(startH)}:00:00.000+05:30`).toISOString(),
    endsAt: new Date(`${date}T${pad(endH)}:00:00.000+05:30`).toISOString(),
  };
}

export function amenityBody(name: string): Json {
  return {
    name,
    openMinute: 360,
    closeMinute: 1320,
    slotDurationMinutes: 60,
    maxBookingHours: 4,
    maxAdvanceDays: 30,
  };
}

export function ticketBody(issuePhotoKey?: string): Json {
  return {
    category: 'PLUMBING',
    priority: 'MEDIUM',
    title: `E2E leak ${randomUUID().slice(0, 8)}`,
    description: 'Kitchen tap drips onto the floor',
    ...(issuePhotoKey ? { issuePhotoKey } : {}),
  };
}

export async function uploadHelpdeskPhoto(h: CommunityHarness, who: UserKey, mark: string) {
  const res = await h
    .http()
    .post('/api/v1/helpdesk/photos')
    .set(h.auth(who))
    .attach('file', Buffer.concat([JPEG, Buffer.from(mark)]), 'x.jpg');
  return { status: res.status, token: (res.body as { photoToken?: string }).photoToken ?? '' };
}

/** Walks every key and string leaf; UUID id fields skip A/101 substring checks. */
export function calendarLeaks(body: unknown, secrets: string[]): string[] {
  const hits: string[] = [];
  const walk = (value: unknown, path: string) => {
    if (typeof value === 'string') {
      const opaque = /(^|\.)(id|amenityId)$/.test(path);
      for (const s of secrets) {
        if (value.includes(s)) hits.push(`${path}=${value}`);
      }
      const structural = /(^|\.)(status|startsAt|endsAt|version)$/.test(path);
      if (!opaque && !structural && (value.includes('A') || value.includes('101') || value.includes('A-101'))) {
        hits.push(`${path}=${value}`);
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((v, i) => walk(v, `${path}[${i}]`));
      return;
    }
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if (/^(wing|flatNumber|purpose|flatId|phone|displayName|bookedByUserId)$/i.test(k)) {
          hits.push(`${path}.${k} (forbidden key)`);
        }
        walk(v, path ? `${path}.${k}` : k);
      }
    }
  };
  walk(body, '');
  return hits;
}

export function photoKeyLeaks(body: unknown): string[] {
  const json = JSON.stringify(body);
  const hits: string[] = [];
  if (/issuePhotoKey|resolutionPhotoKey/.test(json)) hits.push('photo key field');
  if (/helpdesk-photos\/|kyc-vault\/|gate-photos\//.test(json)) hits.push('storage path');
  return hits;
}

export function helpdeskEndpoints(ticketId: string): HttpCall[] {
  return [
    { method: 'post', path: '/api/v1/helpdesk/photos' },
    { method: 'post', path: '/api/v1/helpdesk/tickets', body: ticketBody() },
    { method: 'get', path: '/api/v1/helpdesk/tickets' },
    { method: 'get', path: `/api/v1/helpdesk/tickets/${ticketId}/photos/issue` },
    { method: 'patch', path: `/api/v1/helpdesk/tickets/${ticketId}/assign`, body: { assignedToName: 'Tech' } },
    { method: 'patch', path: `/api/v1/helpdesk/tickets/${ticketId}/status`, body: { status: 'ESCALATED' } },
    { method: 'patch', path: `/api/v1/helpdesk/tickets/${ticketId}/cancel` },
    { method: 'post', path: `/api/v1/helpdesk/tickets/${ticketId}/rating`, body: { rating: 5 } },
    { method: 'patch', path: `/api/v1/helpdesk/tickets/${ticketId}/reopen`, body: { reason: 'still broken' } },
  ];
}

export function amenityEndpoints(amenityId: string, bookingId: string, date: string): HttpCall[] {
  const slot = istWindow(date, 16, 18);
  return [
    { method: 'get', path: '/api/v1/amenities' },
    { method: 'post', path: '/api/v1/amenities', body: amenityBody(`Guard Hall ${randomUUID().slice(0, 6)}`) },
    { method: 'get', path: '/api/v1/amenities/bookings/my-flat' },
    { method: 'patch', path: `/api/v1/amenities/bookings/${bookingId}/cancel`, body: {} },
    { method: 'patch', path: `/api/v1/amenities/${amenityId}`, body: { location: 'Hacked' } },
    { method: 'get', path: `/api/v1/amenities/${amenityId}/bookings?date=${date}` },
    { method: 'post', path: `/api/v1/amenities/${amenityId}/bookings`, body: slot },
  ];
}

export async function cleanupFeature4(
  h: CommunityHarness,
  amenityIds: string[],
  ticketIds: string[],
) {
  await h.prisma.amenityBooking.deleteMany({ where: { amenityId: { in: amenityIds } } });
  await h.prisma.amenity.deleteMany({ where: { id: { in: amenityIds } } });
  await h.prisma.helpdeskTicket.deleteMany({ where: { id: { in: ticketIds } } });
  await restoreResidents(h);
}
