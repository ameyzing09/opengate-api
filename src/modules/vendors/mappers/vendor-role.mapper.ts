import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import { isoDate } from '../../../common/time/ist-date.js';
import type {
  VendorAmcContractDomain,
  VendorAmcContractDto,
  VendorDomain,
  VendorDto,
  VendorServiceLogDomain,
  VendorServiceLogDto,
} from '../vendors.types.js';

function denyRestricted(): never {
  throw new ForbiddenException('Insufficient role for this resource');
}

export class VendorRoleMapper extends BaseRoleMapper<VendorDomain, VendorDto> {
  override mapForRole(role: Role, domain: VendorDomain): VendorDto {
    if (role === Role.GUARD || role === Role.RESIDENT) {
      denyRestricted();
    }
    return super.mapForRole(role, domain);
  }

  mapList(role: Role, items: VendorDomain[]): VendorDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  mapContract(
    role: Role,
    domain: VendorAmcContractDomain,
  ): VendorAmcContractDto {
    this.mapForRole(role, stubVendor());
    return {
      id: domain.id,
      vendorId: domain.vendorId,
      contractTitle: domain.contractTitle,
      startDate: isoDate(domain.startDate),
      endDate: isoDate(domain.endDate),
      annualCostPaise: domain.annualCostPaise,
      serviceFrequency: domain.serviceFrequency,
      notes: domain.notes,
      isActive: domain.isActive,
      createdAt: domain.createdAt.toISOString(),
    };
  }

  mapLog(role: Role, domain: VendorServiceLogDomain): VendorServiceLogDto {
    this.mapForRole(role, stubVendor());
    return {
      id: domain.id,
      vendorId: domain.vendorId,
      contractId: domain.contractId,
      servicedAt: isoDate(domain.servicedAt),
      summary: domain.summary,
      createdAt: domain.createdAt.toISOString(),
    };
  }

  protected forCommittee(domain: VendorDomain): VendorDto {
    return projectVendor(domain);
  }

  protected forGuard(): VendorDto {
    denyRestricted();
  }

  protected forResident(): VendorDto {
    denyRestricted();
  }
}

function projectVendor(domain: VendorDomain): VendorDto {
  return {
    id: domain.id,
    name: domain.name,
    serviceCategory: domain.serviceCategory,
    contactPerson: domain.contactPerson,
    phone: domain.phone,
    email: domain.email,
    gstNumber: domain.gstNumber,
    isActive: domain.isActive,
    activeContractCount: domain.activeContractCount,
    createdAt: domain.createdAt.toISOString(),
    updatedAt: domain.updatedAt.toISOString(),
  };
}

function stubVendor(): VendorDomain {
  const now = new Date(0);
  return {
    id: '',
    name: '',
    serviceCategory: 'OTHER' as VendorDomain['serviceCategory'],
    contactPerson: '',
    phone: '',
    email: null,
    gstNumber: null,
    isActive: true,
    activeContractCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}
