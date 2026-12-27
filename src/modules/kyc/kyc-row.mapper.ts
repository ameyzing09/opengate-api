import type { Flat, KycDocument, TenantLease } from '@prisma/client';
import {
  KycDocType,
  KycVerificationStatus,
} from '../../common/enums/kyc.enum.js';
import type { KycDocumentDomain, TenantLeaseDomain } from './kyc.types.js';

export function toLease(
  row: TenantLease & { flat: Flat },
): TenantLeaseDomain {
  return {
    id: row.id,
    flatId: row.flatId,
    wing: row.flat.wing,
    flatNumber: row.flat.flatNumber,
    tenantFullName: row.tenantFullName,
    tenantPhone: row.tenantPhone,
    tenantEmail: row.tenantEmail,
    leaseStartDate: row.leaseStartDate,
    leaseEndDate: row.leaseEndDate,
    verificationStatus: row.verificationStatus as KycVerificationStatus,
    rejectionReason: row.rejectionReason,
    verifiedByUserId: row.verifiedByUserId,
    verifiedAt: row.verifiedAt,
    isActive: row.isActive,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toDocument(row: KycDocument): KycDocumentDomain {
  return {
    id: row.id,
    flatId: row.flatId,
    tenantLeaseId: row.tenantLeaseId,
    docType: row.docType as KycDocType,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    storageKey: row.storageKey,
    verificationStatus: row.verificationStatus as KycVerificationStatus,
    reviewNote: row.reviewNote,
    uploadedByUserId: row.uploadedByUserId,
    reviewedByUserId: row.reviewedByUserId,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
  };
}

export function parseIsoDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}
