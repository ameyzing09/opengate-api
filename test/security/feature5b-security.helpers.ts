import { expect } from 'vitest';
import {
  USERS,
  type CommunityHarness,
  type UserKey,
} from '../community/community-app.helper.js';

export const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
export const PASSWORD = 'Test@1234';
export const SUCCESSOR_EMAIL = 'e2e-f5b-successor@opengate.local';
export const BILL_A101 = '5e2e5b14-0000-4000-8000-000000000001';
export const BILL_B304 = '5e2e5b14-0000-4000-8000-000000000002';
export const EXPENSE_TITLE = 'F5B Receipt Sentinel';
export const NOC_PURPOSE = 'F5B-B304-SALE';
export const DOC_PUBLIC = 'F5B Public Bylaws';
export const DOC_SECRET = 'F5B Committee Blueprint';
const LEAK_KEY =
  /^(receiptStorageKey|storageKey|flatId|flatNumber|wing|totalDuePaise|unpaidBillsCount|outstandingPaise|paidPaise)$/i;

export type Json = Record<string, unknown>;
export type HttpCall = { method: 'get' | 'post' | 'patch'; path: string; body?: Json };
export type SeedIds = {
  expenseId: string; vendorId: string; publicDocId: string; secretDocId: string;
};

export async function flatId(h: CommunityHarness, wing: string, no: string): Promise<string> {
  return (await h.prisma.flat.findFirstOrThrow({ where: { wing, flatNumber: no } })).id;
}

export function fileBytes(res: { body: unknown; text?: string }): Buffer {
  if (Buffer.isBuffer(res.body)) return res.body;
  if (typeof res.body === 'string') return Buffer.from(res.body);
  return Buffer.from(res.text ?? '');
}

export function leakHits(value: unknown, path = ''): string[] {
  if (value === null || value === undefined) return [];
  if (typeof value === 'string') return stringLeaks(value, path);
  if (typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap((item, i) => leakHits(item, `${path}[${i}]`));
  return Object.entries(value as Json).flatMap(([key, child]) => {
    const childPath = path ? `${path}.${key}` : key;
    const keyHits = LEAK_KEY.test(key) ? [`${childPath}:forbidden-key`] : [];
    return [...keyHits, ...leakHits(child, childPath)];
  });
}

function stringLeaks(value: string, path: string): string[] {
  const hits: string[] = [];
  if (/ledger-receipts\//.test(value)) hits.push(`${path}:receipt-path`);
  if (/A-101|B-304/.test(value)) hits.push(`${path}:flat-label`);
  if (/receiptStorageKey/.test(value)) hits.push(`${path}:storage-key`);
  return hits;
}

export function defaulterLeaks(body: unknown): boolean {
  return /totalDuePaise|unpaidBillsCount|A-101|"101"|450000/.test(JSON.stringify(body));
}

export function cookieHeader(setCookie: string | string[] | undefined): string {
  const parts = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return parts.map((row) => row.split(';')[0] ?? '').filter(Boolean).join('; ');
}

export async function loginCookie(
  h: CommunityHarness, email: string,
): Promise<{ access: string; cookie: string }> {
  const res = await h.http().post('/api/v1/auth/login').send({ identifier: email, secret: PASSWORD });
  return {
    access: (res.body as { accessToken: string }).accessToken,
    cookie: cookieHeader(res.headers['set-cookie']),
  };
}

export function billBody(): Json {
  return { billingPeriod: '2026-12', amountPaise: 1000, dueDate: '2026-12-15' };
}
export function payBody(): Json { return { paymentAmountPaise: 1 }; }
export function expenseBody(): Json {
  return { title: 'F5B Forbidden Expense', category: 'OTHER', vendorName: 'X',
    amountPaise: 100, expenseDate: '2026-12-01', paymentMode: 'CASH' };
}
export function vendorBody(): Json {
  return { name: 'F5B Intruder Vendor', serviceCategory: 'OTHER',
    contactPerson: 'X', phone: '+919700019999' };
}

export function moneyCalls(a101: string, billId: string): HttpCall[] {
  return [
    { method: 'post', path: '/api/v1/ledger/bills/generate', body: billBody() },
    { method: 'patch', path: `/api/v1/ledger/bills/${billId}/payment`, body: payBody() },
    { method: 'post', path: `/api/v1/ledger/flats/${a101}/noc`, body: { purpose: 'x' } },
    { method: 'post', path: '/api/v1/ledger/expenses', body: expenseBody() },
  ];
}

export function send(h: CommunityHarness, who: UserKey, call: HttpCall) {
  const req = h.http()[call.method](call.path).set(h.auth(who));
  return call.body ? req.send(call.body) : req;
}

const SENTINEL_PHONE = '+919700015551';
const PII_KEY = /^(phone|email|passwordHash|identifier|kyc|kycPath|kycStatus)$/i;
const ROW_KEYS = ['displayName', 'flatLabel', 'id', 'role'];
const ELIGIBLE_ROLES = ['CHAIRMAN', 'SECRETARY', 'TREASURER', 'RESIDENT'];

export function piiKeyHits(value: unknown): string[] {
  if (value === null || typeof value !== 'object') {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => piiKeyHits(item));
  }
  return Object.entries(value as Json).flatMap(([key, child]) => [
    ...(PII_KEY.test(key) ? [key] : []),
    ...piiKeyHits(child),
  ]);
}

export async function stampEligibleSentinel(h: CommunityHarness): Promise<void> {
  await h.prisma.user.update({
    where: { email: USERS.b304.email },
    data: { phone: SENTINEL_PHONE },
  });
}

export type EligibleSecrets = {
  phone: string;
  passwordHash: string;
  guardId: string;
};

export async function eligibleSecrets(h: CommunityHarness): Promise<EligibleSecrets> {
  const resident = await h.prisma.user.findUniqueOrThrow({
    where: { email: USERS.b304.email },
  });
  const guard = await h.prisma.user.findUniqueOrThrow({
    where: { email: USERS.guard.email },
  });
  return {
    phone: resident.phone ?? SENTINEL_PHONE,
    passwordHash: resident.passwordHash,
    guardId: guard.id,
  };
}

type EligibleRow = {
  id: string;
  displayName: string;
  role: string;
  flatLabel: string | null;
};

export function assertEligibleUsers(body: unknown, secrets: EligibleSecrets): void {
  const envelope = body as { data: EligibleRow[]; version: string };
  expect(Object.keys(envelope).sort()).toEqual(['data', 'version']);
  expect(envelope.version.length).toBeGreaterThan(0);
  expect(piiKeyHits(body)).toEqual([]);
  const json = JSON.stringify(body);
  expect(json).not.toContain(secrets.phone);
  expect(json).not.toContain(secrets.passwordHash);
  expect(json).not.toContain(secrets.guardId);
  expect(envelope.data.some((row) => row.role === 'GUARD')).toBe(false);
  for (const row of envelope.data) {
    expect(Object.keys(row).sort()).toEqual(ROW_KEYS);
    expect(ELIGIBLE_ROLES).toContain(row.role);
  }
  const labeled = envelope.data.find((row) => row.displayName === USERS.b304.email);
  expect(labeled?.flatLabel).toBe('B-304');
  expect(labeled?.role).toBe('RESIDENT');
  assertCommitteeThenName(envelope.data);
}

function assertCommitteeThenName(rows: EligibleRow[]): void {
  let seenResident = false;
  let previous = '';
  let previousGroup = '';
  for (const row of rows) {
    const group = row.role === 'RESIDENT' ? 'resident' : 'committee';
    if (group === 'resident') {
      seenResident = true;
    }
    expect(seenResident && group === 'committee').toBe(false);
    if (group === previousGroup) {
      const order = row.displayName.localeCompare(previous, 'en', {
        sensitivity: 'base',
      });
      expect(order).toBeGreaterThanOrEqual(0);
    }
    previous = row.displayName;
    previousGroup = group;
  }
}
