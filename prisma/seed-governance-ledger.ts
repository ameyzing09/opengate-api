import type { PrismaClient } from '@prisma/client';
import {
  GovernanceDocCategory,
  GovernanceDocVisibility,
  VendorServiceCategory,
} from '@prisma/client';
import { seedLedger } from './seed-ledger.js';

const DOC_PUBLIC_ID = '5eed000f-0000-4000-8000-000000000001';
const DOC_SECRET_ID = '5eed000f-0000-4000-8000-000000000002';
const DOC_PUBLIC_OBJ = '5eed0010-0000-4000-8000-000000000001';
const DOC_SECRET_OBJ = '5eed0010-0000-4000-8000-000000000002';
const VENDOR_LIFT_ID = '5eed0011-0000-4000-8000-000000000001';
const VENDOR_GEN_ID = '5eed0011-0000-4000-8000-000000000002';
const CONTRACT_ID = '5eed0012-0000-4000-8000-000000000001';
const LOG_ID = '5eed0013-0000-4000-8000-000000000001';
const DAY_MS = 24 * 60 * 60 * 1000;
const PDF_STUB = Buffer.from('%PDF-1.1\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

export async function seedGovernanceVendorsLedger(
  prisma: PrismaClient,
  flatByLabel: Map<string, string>,
): Promise<void> {
  const a101 = requireFlat(flatByLabel, 'A-101');
  const b304 = requireFlat(flatByLabel, 'B-304');
  const secretary = await prisma.user.findUniqueOrThrow({
    where: { email: 'secretary@opengate.local' },
  });
  const treasurer = await prisma.user.findUniqueOrThrow({
    where: { email: 'treasurer@opengate.local' },
  });
  await seedDocuments(prisma, secretary.id);
  await seedVendors(prisma, secretary.id);
  await seedLedger(prisma, a101, b304, treasurer.id);
}

function requireFlat(flatByLabel: Map<string, string>, label: string): string {
  const id = flatByLabel.get(label);
  if (!id) {
    throw new Error(`Seed flat ${label} missing`);
  }
  return id;
}

async function seedDocuments(
  prisma: PrismaClient,
  secretaryId: string,
): Promise<void> {
  const publicKey = `governance-docs/${DOC_PUBLIC_OBJ}.pdf`;
  const secretKey = `governance-docs/${DOC_SECRET_OBJ}.pdf`;
  await upsertDoc(prisma, {
    id: DOC_PUBLIC_ID,
    title: 'Society Bylaws',
    category: GovernanceDocCategory.BYLAWS,
    visibility: GovernanceDocVisibility.PUBLIC,
    fileName: 'bylaws.pdf',
    storageKey: publicKey,
    uploadedByUserId: secretaryId,
  });
  await upsertDoc(prisma, {
    id: DOC_SECRET_ID,
    title: 'Clubhouse Blueprint',
    category: GovernanceDocCategory.BLUEPRINT,
    visibility: GovernanceDocVisibility.COMMITTEE_ONLY,
    fileName: 'blueprint.pdf',
    storageKey: secretKey,
    uploadedByUserId: secretaryId,
  });
  await maybeUploadPdf('governance-docs', publicKey);
  await maybeUploadPdf('governance-docs', secretKey);
}

async function upsertDoc(
  prisma: PrismaClient,
  input: {
    id: string;
    title: string;
    category: GovernanceDocCategory;
    visibility: GovernanceDocVisibility;
    fileName: string;
    storageKey: string;
    uploadedByUserId: string;
  },
): Promise<void> {
  await prisma.governanceDocument.upsert({
    where: { id: input.id },
    create: {
      ...input,
      mimeType: 'application/pdf',
      sizeBytes: PDF_STUB.length,
    },
    update: { storageKey: input.storageKey },
  });
}

async function seedVendors(
  prisma: PrismaClient,
  secretaryId: string,
): Promise<void> {
  await upsertVendor(prisma, {
    id: VENDOR_LIFT_ID,
    name: 'Apex Elevators',
    serviceCategory: VendorServiceCategory.LIFT,
    contactPerson: 'Ravi Shah',
    phone: '+919800000101',
    email: 'amc@apex.example',
  });
  await upsertVendor(prisma, {
    id: VENDOR_GEN_ID,
    name: 'Sahyadri Power Gensets',
    serviceCategory: VendorServiceCategory.GENERATOR,
    contactPerson: 'Meera Patil',
    phone: '+919800000202',
  });
  await seedLiftContractAndLog(prisma, secretaryId);
}

async function upsertVendor(
  prisma: PrismaClient,
  data: {
    id: string;
    name: string;
    serviceCategory: VendorServiceCategory;
    contactPerson: string;
    phone: string;
    email?: string;
  },
): Promise<void> {
  await prisma.vendor.upsert({
    where: { id: data.id },
    create: data,
    update: {},
  });
}

async function seedLiftContractAndLog(
  prisma: PrismaClient,
  secretaryId: string,
): Promise<void> {
  const today = new Date();
  const end = new Date(today.getTime() + 15 * DAY_MS);
  await prisma.vendorAmcContract.upsert({
    where: { id: CONTRACT_ID },
    create: {
      id: CONTRACT_ID,
      vendorId: VENDOR_LIFT_ID,
      contractTitle: 'Lift AMC 2026',
      startDate: new Date(today.getTime() - 350 * DAY_MS),
      endDate: end,
      annualCostPaise: 18000000,
      serviceFrequency: 'MONTHLY',
      isActive: true,
    },
    update: { endDate: end, isActive: true },
  });
  await prisma.vendorServiceLog.upsert({
    where: { id: LOG_ID },
    create: {
      id: LOG_ID,
      vendorId: VENDOR_LIFT_ID,
      contractId: CONTRACT_ID,
      servicedAt: new Date(today.getTime() - 10 * DAY_MS),
      summary: 'Monthly lift inspection completed.',
      loggedByUserId: secretaryId,
    },
    update: {},
  });
}

async function maybeUploadPdf(bucket: string, storageKey: string): Promise<void> {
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
    await client.putObject(bucket, storageKey, PDF_STUB, PDF_STUB.length, {
      'Content-Type': 'application/pdf',
    });
  } catch {
    // Dry seed: metadata row is enough when MinIO is unreachable.
  }
}
