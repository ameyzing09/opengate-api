import type { PrismaClient } from '@prisma/client';
import {
  FlatMemberRelation,
  KycDocType,
  KycVerificationStatus,
  PetSpecies,
} from '@prisma/client';

const MEMBER_OWNER_ID = '5eed0009-0000-4000-8000-000000000001';
const MEMBER_SPOUSE_ID = '5eed0009-0000-4000-8000-000000000002';
const PET_ID = '5eed000a-0000-4000-8000-000000000001';
const CONTACT_ID = '5eed000b-0000-4000-8000-000000000001';
const LEASE_ID = '5eed000c-0000-4000-8000-000000000001';
const DOC_ID = '5eed000d-0000-4000-8000-000000000001';
const DOC_OBJECT_ID = '5eed000e-0000-4000-8000-000000000001';
const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const PDF_STUB = Buffer.from('%PDF-1.1\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

export function seedLeaseWindow(now = new Date()): {
  leaseStartDate: Date;
  leaseEndDate: Date;
} {
  const todayIst = new Date(now.getTime() + IST_OFFSET_MS)
    .toISOString()
    .slice(0, 10);
  const start = new Date(`${todayIst}T00:00:00.000Z`);
  return {
    leaseStartDate: new Date(start.getTime() - 353 * DAY_MS),
    leaseEndDate: new Date(start.getTime() + 12 * DAY_MS),
  };
}

export async function seedDirectoryAndKyc(
  prisma: PrismaClient,
  flatByLabel: Map<string, string>,
): Promise<void> {
  const b304 = requireFlat(flatByLabel, 'B-304');
  const a101 = requireFlat(flatByLabel, 'A-101');
  await seedB304Directory(prisma, b304);
  await seedA101LeaseAndKyc(prisma, a101);
}

function requireFlat(flatByLabel: Map<string, string>, label: string): string {
  const id = flatByLabel.get(label);
  if (!id) {
    throw new Error(`Seed flat ${label} missing`);
  }
  return id;
}

async function seedB304Directory(
  prisma: PrismaClient,
  flatId: string,
): Promise<void> {
  await prisma.flatMember.upsert({
    where: { id: MEMBER_OWNER_ID },
    create: {
      id: MEMBER_OWNER_ID,
      flatId,
      fullName: 'Resident B-304',
      relation: FlatMemberRelation.OWNER,
      phone: '+919811110304',
      isPrimaryContact: true,
    },
    update: {},
  });
  await prisma.flatMember.upsert({
    where: { id: MEMBER_SPOUSE_ID },
    create: {
      id: MEMBER_SPOUSE_ID,
      flatId,
      fullName: 'Spouse B-304',
      relation: FlatMemberRelation.SPOUSE,
      isEmergencyContact: true,
    },
    update: {},
  });
  await prisma.flatPet.upsert({
    where: { id: PET_ID },
    create: {
      id: PET_ID,
      flatId,
      name: 'Bruno',
      species: PetSpecies.DOG,
      breed: 'Indie',
    },
    update: {},
  });
  await prisma.flatEmergencyContact.upsert({
    where: { id: CONTACT_ID },
    create: {
      id: CONTACT_ID,
      flatId,
      contactName: 'Neighbour C-202',
      relation: 'Neighbour',
      phone: '+919811110202',
    },
    update: {},
  });
}

async function seedA101LeaseAndKyc(
  prisma: PrismaClient,
  flatId: string,
): Promise<void> {
  const resident = await prisma.user.findUniqueOrThrow({
    where: { email: 'resident-a101@opengate.local' },
  });
  const secretary = await prisma.user.findUniqueOrThrow({
    where: { email: 'secretary@opengate.local' },
  });
  const window = seedLeaseWindow();
  await prisma.tenantLease.upsert({
    where: { id: LEASE_ID },
    create: {
      id: LEASE_ID,
      flatId,
      tenantFullName: 'Asha Tenant',
      tenantPhone: '+919811110101',
      tenantEmail: 'tenant-a101@opengate.local',
      leaseStartDate: window.leaseStartDate,
      leaseEndDate: window.leaseEndDate,
      verificationStatus: KycVerificationStatus.VERIFIED,
      verifiedByUserId: secretary.id,
      verifiedAt: new Date(),
      createdByUserId: resident.id,
      isActive: true,
    },
    update: {
      leaseStartDate: window.leaseStartDate,
      leaseEndDate: window.leaseEndDate,
      isActive: true,
      verificationStatus: KycVerificationStatus.VERIFIED,
    },
  });
  const storageKey = `kyc-vault/${flatId}/${DOC_OBJECT_ID}.pdf`;
  await prisma.kycDocument.upsert({
    where: { id: DOC_ID },
    create: {
      id: DOC_ID,
      flatId,
      tenantLeaseId: LEASE_ID,
      docType: KycDocType.RENT_AGREEMENT,
      fileName: 'rent-agreement.pdf',
      mimeType: 'application/pdf',
      sizeBytes: PDF_STUB.length,
      storageKey,
      uploadedByUserId: resident.id,
    },
    update: { storageKey, tenantLeaseId: LEASE_ID },
  });
  await maybeUploadPdfStub(storageKey);
}

async function maybeUploadPdfStub(storageKey: string): Promise<void> {
  if (process.env.STORAGE_DRIVER === 'memory' || !process.env.MINIO_ENDPOINT) {
    return;
  }
  try {
    const { Client } = await import('minio');
    const client = new Client({
      endPoint: process.env.MINIO_ENDPOINT,
      port: Number(process.env.MINIO_PORT ?? 9000),
      useSSL: process.env.MINIO_USE_SSL === 'true',
      accessKey: process.env.MINIO_ACCESS_KEY ?? '',
      secretKey: process.env.MINIO_SECRET_KEY ?? '',
    });
    await client.putObject(
      'kyc-vault',
      storageKey,
      PDF_STUB,
      PDF_STUB.length,
      { 'Content-Type': 'application/pdf' },
    );
  } catch {
    // Dry seed: metadata row is enough when MinIO is unreachable.
  }
}
