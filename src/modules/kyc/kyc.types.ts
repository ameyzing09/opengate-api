import type {
  KycDocType,
  KycVerificationStatus,
  LeaseAlertSeverity,
} from '../../common/enums/kyc.enum.js';

export type TenantLeaseDomain = {
  id: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  tenantFullName: string;
  tenantPhone: string;
  tenantEmail: string | null;
  leaseStartDate: Date;
  leaseEndDate: Date;
  verificationStatus: KycVerificationStatus;
  rejectionReason: string | null;
  verifiedByUserId: string | null;
  verifiedAt: Date | null;
  isActive: boolean;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type TenantLeaseDto = {
  id: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  tenantFullName: string;
  tenantPhone: string;
  tenantEmail: string | null;
  leaseStartDate: string;
  leaseEndDate: string;
  verificationStatus: KycVerificationStatus;
  rejectionReason: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type LeaseAlertDto = {
  id: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  tenantFullName: string;
  leaseEndDate: string;
  daysRemaining: number;
  alertSeverity: LeaseAlertSeverity;
  verificationStatus: KycVerificationStatus;
};

export type KycDocumentDomain = {
  id: string;
  flatId: string;
  tenantLeaseId: string | null;
  docType: KycDocType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  verificationStatus: KycVerificationStatus;
  reviewNote: string | null;
  uploadedByUserId: string;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
};

export type KycDocumentDto = {
  id: string;
  flatId: string;
  tenantLeaseId: string | null;
  docType: KycDocType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  verificationStatus: KycVerificationStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

export type LeaseListFilter = {
  flatId?: string;
  status?: KycVerificationStatus;
};

export type DocumentListFilter = {
  flatId?: string;
  status?: KycVerificationStatus;
};

export type CreateLeaseInput = {
  flatId: string;
  tenantFullName: string;
  tenantPhone: string;
  tenantEmail: string | null;
  leaseStartDate: Date;
  leaseEndDate: Date;
  verificationStatus: KycVerificationStatus;
  verifiedByUserId: string | null;
  verifiedAt: Date | null;
  createdByUserId: string;
};

export type CreateDocumentInput = {
  flatId: string;
  tenantLeaseId: string | null;
  docType: KycDocType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  uploadedByUserId: string;
};

export type StreamedKycFile = {
  body: Buffer;
  contentType: string;
  fileName: string;
};
