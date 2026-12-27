import type { CommunityHarness, UserKey } from '../community/community-app.helper.js';

export const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n',
);
export const A101_TENANT = 'A101TenantSentinel';
export const A101_TENANT_PHONE = '+919700010101';
export const A101_MEMBER = 'A101MemberSentinel';
export const A101_PET = 'A101PetSentinel';
export const A101_CONTACT = 'A101ContactSentinel';
export const EVIL_KEYS = [
  '../gate-photos/secret.pdf',
  'gate-photos/foo.jpg',
  'kyc-vault/../gate-photos/x.pdf',
];

export type Json = Record<string, unknown>;

export async function flatId(
  h: CommunityHarness,
  wing: string,
  no: string,
): Promise<string> {
  const flat = await h.prisma.flat.findFirstOrThrow({
    where: { wing, flatNumber: no },
  });
  return flat.id;
}

export function leaseBody(flatId: string, start: string, end: string): Json {
  return {
    flatId,
    tenantFullName: A101_TENANT,
    tenantPhone: A101_TENANT_PHONE,
    leaseStartDate: start,
    leaseEndDate: end,
  };
}

export async function uploadKyc(
  h: CommunityHarness,
  who: UserKey,
  fields: Record<string, string> = {},
) {
  let req = h
    .http()
    .post('/api/v1/kyc/documents')
    .set(h.auth(who))
    .attach('file', PDF, 'id.pdf')
    .field('docType', 'TENANT_ID_PROOF');
  for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
  return req;
}

export function storageLeaks(body: unknown): string[] {
  const json = JSON.stringify(body);
  const hits: string[] = [];
  if (/storageKey/.test(json)) hits.push('storageKey field');
  if (/kyc-vault\/|gate-photos\/|helpdesk-photos\//.test(json)) {
    hits.push('storage path');
  }
  return hits;
}

export function fileBytes(res: { body: unknown; text?: string }): Buffer {
  if (Buffer.isBuffer(res.body)) return res.body;
  if (typeof res.body === 'string') return Buffer.from(res.body);
  return Buffer.from(res.text ?? '');
}

export function rbacCalls(flatId: string, docId: string) {
  return [
    { method: 'get' as const, path: '/api/v1/directory/flats' },
    { method: 'get' as const, path: `/api/v1/directory/flats/${flatId}` },
    { method: 'get' as const, path: '/api/v1/kyc/leases' },
    { method: 'get' as const, path: '/api/v1/kyc/leases/expiring' },
    { method: 'get' as const, path: '/api/v1/kyc/documents' },
    { method: 'get' as const, path: `/api/v1/kyc/documents/${docId}/file` },
  ];
}

export async function seedA101Directory(h: CommunityHarness, a101: string) {
  const member = await h
    .http()
    .post(`/api/v1/directory/flats/${a101}/members`)
    .set(h.auth('secretary'))
    .send({ fullName: A101_MEMBER, relation: 'OWNER', phone: '+919700010102' });
  const pet = await h
    .http()
    .post(`/api/v1/directory/flats/${a101}/pets`)
    .set(h.auth('secretary'))
    .send({ name: A101_PET, species: 'DOG' });
  const contact = await h
    .http()
    .post(`/api/v1/directory/flats/${a101}/emergency-contacts`)
    .set(h.auth('secretary'))
    .send({
      contactName: A101_CONTACT,
      relation: 'Neighbor',
      phone: '+919700010103',
    });
  return {
    memberId: (member.body as { id: string }).id,
    petId: (pet.body as { id: string }).id,
    contactId: (contact.body as { id: string }).id,
    memberStatus: member.status,
    petStatus: pet.status,
    contactStatus: contact.status,
  };
}

export async function cleanupFeature5a(
  h: CommunityHarness,
  a101: string,
  b304: string,
) {
  await h.prisma.kycDocument.deleteMany({
    where: { fileName: 'id.pdf', flatId: { in: [a101, b304] } },
  });
  await h.prisma.tenantLease.deleteMany({
    where: { tenantFullName: { in: [A101_TENANT, 'CorruptWindow'] } },
  });
  await h.prisma.flatMember.deleteMany({
    where: { flatId: a101, fullName: A101_MEMBER },
  });
  await h.prisma.flatPet.deleteMany({
    where: { flatId: a101, name: A101_PET },
  });
  await h.prisma.flatEmergencyContact.deleteMany({
    where: { flatId: a101, contactName: A101_CONTACT },
  });
}
