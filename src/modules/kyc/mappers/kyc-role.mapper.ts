import { ForbiddenException } from '@nestjs/common';
import { KycVerificationStatus } from '../../../common/enums/kyc.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type {
  KycDocumentDomain,
  KycDocumentDto,
  TenantLeaseDomain,
  TenantLeaseDto,
} from '../kyc.types.js';

function denyRestricted(): never {
  throw new ForbiddenException('Insufficient role for this resource');
}

export class KycRoleMapper extends BaseRoleMapper<
  TenantLeaseDomain,
  TenantLeaseDto
> {
  override mapForRole(role: Role, domain: TenantLeaseDomain): TenantLeaseDto {
    if (role === Role.GUARD || role === Role.TREASURER) {
      denyRestricted();
    }
    return super.mapForRole(role, domain);
  }

  mapLeaseList(role: Role, items: TenantLeaseDomain[]): TenantLeaseDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  mapDocument(role: Role, domain: KycDocumentDomain): KycDocumentDto {
    this.mapForRole(role, stubLease(domain.flatId));
    return {
      id: domain.id,
      flatId: domain.flatId,
      tenantLeaseId: domain.tenantLeaseId,
      docType: domain.docType,
      fileName: domain.fileName,
      mimeType: domain.mimeType,
      sizeBytes: domain.sizeBytes,
      verificationStatus: domain.verificationStatus,
      reviewNote: domain.reviewNote,
      reviewedAt: domain.reviewedAt?.toISOString() ?? null,
      createdAt: domain.createdAt.toISOString(),
    };
  }

  mapDocumentList(role: Role, items: KycDocumentDomain[]): KycDocumentDto[] {
    return items.map((item) => this.mapDocument(role, item));
  }

  protected forCommittee(domain: TenantLeaseDomain): TenantLeaseDto {
    return projectLease(domain);
  }

  protected forGuard(): TenantLeaseDto {
    denyRestricted();
  }

  protected forResident(domain: TenantLeaseDomain): TenantLeaseDto {
    return projectLease(domain);
  }
}

function stubLease(flatId: string): TenantLeaseDomain {
  const now = new Date(0);
  return {
    id: '',
    flatId,
    wing: '',
    flatNumber: '',
    tenantFullName: '',
    tenantPhone: '',
    tenantEmail: null,
    leaseStartDate: now,
    leaseEndDate: now,
    verificationStatus: KycVerificationStatus.PENDING,
    rejectionReason: null,
    verifiedByUserId: null,
    verifiedAt: null,
    isActive: true,
    createdByUserId: '',
    createdAt: now,
    updatedAt: now,
  };
}

function projectLease(domain: TenantLeaseDomain): TenantLeaseDto {
  return {
    id: domain.id,
    flatId: domain.flatId,
    wing: domain.wing,
    flatNumber: domain.flatNumber,
    tenantFullName: domain.tenantFullName,
    tenantPhone: domain.tenantPhone,
    tenantEmail: domain.tenantEmail,
    leaseStartDate: domain.leaseStartDate.toISOString().slice(0, 10),
    leaseEndDate: domain.leaseEndDate.toISOString().slice(0, 10),
    verificationStatus: domain.verificationStatus,
    rejectionReason: domain.rejectionReason,
    isActive: domain.isActive,
    createdAt: domain.createdAt.toISOString(),
    updatedAt: domain.updatedAt.toISOString(),
  };
}
