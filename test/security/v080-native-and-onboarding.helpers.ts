import { hashOnboardingSecret } from '../../src/modules/onboarding/domain/onboarding-code.js';
import { PASSWORD, PII, SOCIETY_CODE, type UserKey, type V080Harness } from './v080-app.helper.js';

export const FLAT_CODE = 'V080RAC1';
export const FAMILY_CODE = 'V080FAM2';
export const EXPIRED_CODE = 'V080EXP3';
export const REVOKED_CODE = 'V080REV4';
export const GUARD_PIN = '654321';

export function cookieHasRefresh(headers: Record<string, unknown>): boolean {
  const raw = headers['set-cookie'];
  const list = Array.isArray(raw) ? raw.map(String) : typeof raw === 'string' ? [raw] : [];
  return list.some((row) => row.includes('opengate_refresh='));
}

export function bootstrapBody() {
  return {
    societyName: 'V080 Race Society', societyCode: 'V080BOOT',
    publicBaseUrl: 'http://localhost:3000', gateNames: ['Main'],
    chairman: {
      displayName: 'Race Chair', email: 'v080-boot-chair@opengate.local', password: PASSWORD,
    },
  };
}

export function activateBody(
  mode: 'FLAT_INVITE' | 'FAMILY_JOIN',
  wing: string, flatNumber: string, code: string, phone: string,
) {
  return {
    mode, wing, flatNumber, code, phone, displayName: `Join ${phone}`, password: PASSWORD,
  };
}

export function committeeCalls(): Array<{ method: 'get' | 'post' | 'patch'; path: string; body?: object }> {
  const plan = {
    wings: ['Z'], startFloor: 1, endFloor: 1, flatsPerFloor: 1, pattern: 'FLOOR_UNIT',
  };
  return [
    { method: 'post', path: '/api/v1/onboarding/structure/preview', body: plan },
    { method: 'post', path: '/api/v1/onboarding/structure/commit', body: plan },
    { method: 'post', path: '/api/v1/onboarding/import/residents/preview', body: { csv: 'x' } },
    { method: 'post', path: '/api/v1/onboarding/import/residents/commit', body: { csv: 'x' } },
    { method: 'post', path: '/api/v1/onboarding/import/daily-help/preview', body: { csv: 'x' } },
    { method: 'post', path: '/api/v1/onboarding/import/daily-help/commit', body: { csv: 'x' } },
    { method: 'post', path: '/api/v1/onboarding/import/vehicles/preview', body: { csv: 'x' } },
    { method: 'post', path: '/api/v1/onboarding/import/vehicles/commit', body: { csv: 'x' } },
    { method: 'get', path: '/api/v1/onboarding/requests' },
    { method: 'patch', path: '/api/v1/onboarding/requests/00000000-0000-4000-8000-000000000001/review',
      body: { decision: 'APPROVE' } },
    { method: 'post', path: '/api/v1/onboarding/requests/bulk-approve',
      body: { requestIds: ['00000000-0000-4000-8000-000000000001'] } },
    { method: 'post', path: '/api/v1/onboarding/guards',
      body: { displayName: 'X', phone: '9800011199', pin: GUARD_PIN } },
    { method: 'post', path: '/api/v1/onboarding/guards/00000000-0000-4000-8000-000000000001/provision-qr' },
    { method: 'get', path: '/api/v1/onboarding/readiness' },
  ];
}

export function piiHits(body: unknown): string[] {
  const json = JSON.stringify(body);
  return [PII.name, PII.phone, PII.email, '9876543210', 'occupancy', 'OCCUPIED', 'VACANT']
    .filter((needle) => json.toLowerCase().includes(needle.toLowerCase()));
}

export function secretHits(body: unknown): boolean {
  return /passwordHash|\$2[aby]\$|654321/.test(JSON.stringify(body));
}

export async function seedFlatInvite(
  h: V080Harness, flatId: string, code: string,
  patch: { expiresAt?: Date; revokedAt?: Date } = {},
): Promise<void> {
  const chairman = await h.prisma.user.findUniqueOrThrow({
    where: { email: 'v080-chairman@opengate.local' },
  });
  await h.prisma.flatActivationInvite.deleteMany({ where: { codeHash: hashOnboardingSecret(code) } });
  await h.prisma.flatActivationInvite.create({
    data: {
      flatId, targetName: 'Invitee', residentType: 'OWNER',
      codeHash: hashOnboardingSecret(code),
      expiresAt: patch.expiresAt ?? new Date(Date.now() + 86_400_000),
      revokedAt: patch.revokedAt, createdByUserId: chairman.id,
    },
  });
}

export async function seedFamilyInvite(
  h: V080Harness, flatId: string, maxUses: number,
): Promise<string> {
  const owner = await h.prisma.user.findUniqueOrThrow({
    where: { email: 'v080-b304@opengate.local' },
  });
  await h.prisma.familyJoinInvite.deleteMany({ where: { codeHash: hashOnboardingSecret(FAMILY_CODE) } });
  const row = await h.prisma.familyJoinInvite.create({
    data: {
      flatId, createdByUserId: owner.id, maxUses, usesCount: 0,
      codeHash: hashOnboardingSecret(FAMILY_CODE),
      expiresAt: new Date(Date.now() + 86_400_000),
    },
  });
  return row.id;
}

export async function sendAs(
  h: V080Harness, who: UserKey,
  call: { method: 'get' | 'post' | 'patch'; path: string; body?: object },
) {
  const req = h.http()[call.method](call.path).set(h.auth(who));
  return call.body ? req.send(call.body) : req;
}

export function publicPaths(): string[] {
  return ['/api/v1/public/society-info', `/api/v1/public/flats-structure?societyCode=${SOCIETY_CODE}`];
}
