import { BaseRoleMapper } from '../../src/common/security/privacy-wall.mapper.js';
import { randomUUID } from 'node:crypto';
import type { CommunityHarness } from '../community/community-app.helper.js';

export const JPEG_HEAD = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
export const A101_PHONE = '+917700011122';
export const B304_PHONE = '+917700033344';
export const A101_NAME = 'Aanya Sentinelkapoor';
export const B304_NAME = 'Bhavesh Sentinelrao';
export const STAFF_PHONE = '+919822233344';

export type Json = Record<string, unknown>;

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

export async function flatId(h: CommunityHarness, wing: string, no: string) {
  const flat = await h.prisma.flat.findFirstOrThrow({
    where: { wing, flatNumber: no },
  });
  return flat.id;
}

export async function uploadPhoto(h: CommunityHarness, marker: string) {
  const body = Buffer.concat([JPEG_HEAD, Buffer.from(marker)]);
  const res = await h
    .http()
    .post('/api/v1/gate/photos')
    .set(h.auth('guard'))
    .attach('file', body, 'x.jpg');
  return (res.body as { photoObjectKey: string }).photoObjectKey;
}

export function entryBody(flat: string, photoObjectKey?: string): Json {
  return {
    clientIdempotencyKey: randomUUID(),
    flatId: flat,
    entryType: 'VISITOR',
    visitorName: 'Adversary Visitor',
    photoObjectKey,
    isOfflineCaptured: false,
    clientCapturedAt: new Date().toISOString(),
  };
}

/** Walks every key and string leaf; returns human-readable leak findings. */
export function findLeaks(
  body: unknown,
  rules: { keys: RegExp; contains: string[]; exact?: string[] },
  path = '$',
): string[] {
  if (typeof body === 'string') {
    const hit =
      rules.contains.some((n) => body.includes(n)) ||
      (rules.exact ?? []).includes(body);
    return hit ? [`${path}=${body}`] : [];
  }
  if (Array.isArray(body)) {
    return body.flatMap((v, i) => findLeaks(v, rules, `${path}[${i}]`));
  }
  if (body && typeof body === 'object') {
    return Object.entries(body).flatMap(([k, v]) => [
      ...(rules.keys.test(k) ? [`${path}.${k} (forbidden key)`] : []),
      ...findLeaks(v, rules, `${path}.${k}`),
    ]);
  }
  return [];
}

export const VEHICLE_KEYS = ['displayPlate', 'flatNumber', 'id', 'makeModel', 'stickerNumber', 'vehicleType', 'wing'];
export const PII_KEYS = /^(phone|mobile|email|pin|pinCode|qrPayload|qrCodeToken|displayName|residentName|passwordHash|kycPath|ownerName)$/i;
export const PII_VALUES = ['9822233344', '7700011122', '7700033344', A101_NAME, B304_NAME, 'OPENGATE:HELP', '@opengate.local'];

export function evilKeys(ok: string): string[] {
  return [
    'kyc-vault/aadhaar.jpg', '../kyc-vault/aadhaar.jpg', 'gate-photos/../kyc-vault/aadhaar.jpg',
    'gate-photos/2026/01/../../../kyc-vault/a.jpg', 'gate-photos/%2e%2e/kyc-vault/a.jpg',
    'gate-photos\\..\\kyc-vault\\a.jpg', '/etc/passwd', `${ok}\n`, `${ok}%00.png`,
    `${ok}/../../x.jpg`, `${ok}\u0000`, `x/${ok}`, ok.replace('.jpg', '.exe'),
  ];
}

export async function cleanup(h: CommunityHarness, entries: string[], staff: string[], plates: string[]) {
  await h.prisma.gateEntry.deleteMany({ where: { clientIdempotencyKey: { in: entries } } });
  await h.prisma.dailyHelpAttendance.deleteMany({ where: { staffId: { in: staff } } });
  await h.prisma.dailyHelpFlatLink.deleteMany({ where: { staffId: { in: staff } } });
  await h.prisma.dailyHelpStaff.deleteMany({ where: { id: { in: staff } } });
  await h.prisma.vehicle.deleteMany({ where: { plateNumber: { in: plates } } });
  await restoreResidents(h);
}

/** Minimal concrete mapper whose projections are distinguishable. */
export class ProbeMapper extends BaseRoleMapper<object, string> {
  protected forCommittee = () => 'committee';
  protected forGuard = () => 'guard';
  protected forResident = () => 'resident';
}
