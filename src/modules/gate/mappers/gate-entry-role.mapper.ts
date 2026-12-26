import { GateEntryType } from '../../../common/enums/gate-entry-type.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type { GateEntryDomain, GateEntryDto } from '../gate.types.js';

export class GateEntryRoleMapper extends BaseRoleMapper<
  GateEntryDomain,
  GateEntryDto
> {
  mapList(role: Role, entries: GateEntryDomain[]): GateEntryDto[] {
    return entries.map((entry) => this.mapForRole(role, entry));
  }

  protected forCommittee(domain: GateEntryDomain): GateEntryDto {
    return this.project(domain, true);
  }

  protected forGuard(domain: GateEntryDomain): GateEntryDto {
    // Explicit ALLOWLIST: new columns never reach Guards unless added here.
    // clientIdempotencyKey / isHighPriority are guard-originated or derived
    // and are required for offline sync reconciliation.
    const dto: GateEntryDto = {
      id: domain.id,
      clientIdempotencyKey: domain.clientIdempotencyKey,
      flatId: domain.flatId,
      wing: domain.wing,
      flatNumber: domain.flatNumber,
      entryType: domain.entryType,
      status: domain.status,
      isHighPriority: domain.entryType === GateEntryType.CHILD_EXIT,
      hasPhoto: Boolean(domain.photoObjectKey),
      isOfflineCaptured: domain.isOfflineCaptured,
      clientCapturedAt: domain.clientCapturedAt.toISOString(),
      createdAt: domain.createdAt.toISOString(),
    };
    if (domain.visitorName) {
      dto.visitorName = domain.visitorName;
    }
    if (domain.deliveryPartner) {
      dto.deliveryPartner = domain.deliveryPartner;
    }
    if (domain.vehicleNumber) {
      dto.vehicleNumber = domain.vehicleNumber;
    }
    if (domain.decidedAt) {
      dto.decidedAt = domain.decidedAt.toISOString();
    }
    return dto;
  }

  protected forResident(domain: GateEntryDomain): GateEntryDto {
    return this.project(domain, false);
  }

  private project(domain: GateEntryDomain, includeFlatLabel: boolean): GateEntryDto {
    const dto: GateEntryDto = {
      id: domain.id,
      clientIdempotencyKey: domain.clientIdempotencyKey,
      flatId: domain.flatId,
      entryType: domain.entryType,
      status: domain.status,
      isHighPriority: domain.entryType === GateEntryType.CHILD_EXIT,
      hasPhoto: Boolean(domain.photoObjectKey),
      isOfflineCaptured: domain.isOfflineCaptured,
      clientCapturedAt: domain.clientCapturedAt.toISOString(),
      createdAt: domain.createdAt.toISOString(),
    };
    if (includeFlatLabel) {
      dto.wing = domain.wing;
      dto.flatNumber = domain.flatNumber;
    }
    if (domain.visitorName) {
      dto.visitorName = domain.visitorName;
    }
    if (domain.deliveryPartner) {
      dto.deliveryPartner = domain.deliveryPartner;
    }
    if (domain.vehicleNumber) {
      dto.vehicleNumber = domain.vehicleNumber;
    }
    if (domain.note) {
      dto.note = domain.note;
    }
    if (domain.decidedAt) {
      dto.decidedAt = domain.decidedAt.toISOString();
    }
    return dto;
  }
}
