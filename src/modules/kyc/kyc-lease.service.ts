import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { KycVerificationStatus } from '../../common/enums/kyc.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import {
  assertKycCommittee,
  assertKycRole,
  resolveKycFlatId,
  scopedListFlatId,
} from './kyc-access.js';
import {
  addUtcDays,
  clampWithinDays,
  istDateOnly,
  toLeaseAlert,
} from './kyc-lease-alert.js';
import { KycDocumentRepository } from './kyc-document.repository.js';
import { KycLeaseRepository } from './kyc-lease.repository.js';
import { parseIsoDate } from './kyc-row.mapper.js';
import type {
  CreateTenantLeaseDto,
  ExpiringLeasesQueryDto,
  ListLeasesQueryDto,
  ReviewLeaseDto,
} from './dto/kyc.dto.js';
import { KycRoleMapper } from './mappers/kyc-role.mapper.js';
import type { LeaseAlertDto, TenantLeaseDto } from './kyc.types.js';

@Injectable()
export class KycLeaseService {
  private readonly mapper = new KycRoleMapper();

  constructor(
    private readonly leases: KycLeaseRepository,
    private readonly documents: KycDocumentRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async create(
    user: AuthenticatedUser,
    dto: CreateTenantLeaseDto,
  ): Promise<TenantLeaseDto> {
    assertKycRole(user);
    const record = await this.insertLease(user, dto);
    await this.audit.record({
      actorId: user.id,
      action: 'TENANT_LEASE_CREATED',
      resource: `kyc/leases/${record.id}`,
      metadata: {
        leaseId: record.id,
        flatId: record.flatId,
        status: record.verificationStatus,
      },
    });
    return this.mapper.mapForRole(user.role, record);
  }

  async list(
    user: AuthenticatedUser,
    query: ListLeasesQueryDto,
  ): Promise<TenantLeaseDto[]> {
    const flatId = scopedListFlatId(user, query.flatId);
    const rows = await this.leases.list({
      flatId,
      status: query.status,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'TENANT_LEASE_VIEWED',
      resource: 'kyc/leases',
      metadata: { actorRole: user.role, flatId: flatId ?? null, count: rows.length },
    });
    return this.mapper.mapLeaseList(user.role, rows);
  }

  async review(
    user: AuthenticatedUser,
    id: string,
    dto: ReviewLeaseDto,
  ): Promise<TenantLeaseDto> {
    assertKycCommittee(user);
    const existing = await this.leases.findById(id);
    if (!existing) {
      throw new NotFoundException('Lease not found');
    }
    if (
      dto.verificationStatus === KycVerificationStatus.REJECTED &&
      !dto.rejectionReason
    ) {
      throw new BadRequestException({
        code: 'REJECTION_REASON_REQUIRED',
        message: 'rejectionReason is required to reject a lease',
      });
    }
    const saved = await this.leases.review(id, {
      verificationStatus: dto.verificationStatus,
      rejectionReason:
        dto.verificationStatus === KycVerificationStatus.REJECTED
          ? (dto.rejectionReason ?? null)
          : null,
      verifiedByUserId: user.id,
      verifiedAt: new Date(),
    });
    await this.audit.record({
      actorId: user.id,
      action: 'TENANT_LEASE_REVIEWED',
      resource: `kyc/leases/${id}`,
      metadata: { leaseId: id, status: dto.verificationStatus },
    });
    return this.mapper.mapForRole(user.role, saved);
  }

  async expiring(
    user: AuthenticatedUser,
    query: ExpiringLeasesQueryDto,
  ): Promise<LeaseAlertDto[]> {
    assertKycCommittee(user);
    const withinDays = clampWithinDays(query.withinDays);
    const today = istDateOnly();
    const until = addUtcDays(today, withinDays);
    const rows = await this.leases.listExpiring(until);
    await this.audit.record({
      actorId: user.id,
      action: 'TENANT_LEASE_VIEWED',
      resource: 'kyc/leases/expiring',
      metadata: { actorRole: user.role, withinDays, count: rows.length },
    });
    return rows.map((row) => toLeaseAlert(row, today));
  }

  private async insertLease(
    user: AuthenticatedUser,
    dto: CreateTenantLeaseDto,
  ) {
    const flatId = resolveKycFlatId(user, dto.flatId);
    await this.requireFlat(flatId);
    const start = parseIsoDate(dto.leaseStartDate);
    const end = parseIsoDate(dto.leaseEndDate);
    if (!(end.getTime() > start.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_LEASE_WINDOW',
        message: 'leaseEndDate must be after leaseStartDate',
      });
    }
    const status = this.createStatus(user, dto.verificationStatus);
    return this.leases.create({
      flatId,
      tenantFullName: dto.tenantFullName,
      tenantPhone: dto.tenantPhone,
      tenantEmail: dto.tenantEmail ?? null,
      leaseStartDate: start,
      leaseEndDate: end,
      verificationStatus: status,
      verifiedByUserId:
        status === KycVerificationStatus.VERIFIED ? user.id : null,
      verifiedAt: status === KycVerificationStatus.VERIFIED ? new Date() : null,
      createdByUserId: user.id,
    });
  }

  private createStatus(
    user: AuthenticatedUser,
    requested: CreateTenantLeaseDto['verificationStatus'],
  ): KycVerificationStatus {
    if (user.role === Role.RESIDENT) {
      return KycVerificationStatus.PENDING;
    }
    return requested ?? KycVerificationStatus.VERIFIED;
  }

  private async requireFlat(flatId: string): Promise<void> {
    if (!(await this.documents.flatExists(flatId))) {
      throw new NotFoundException('Flat not found');
    }
  }
}
