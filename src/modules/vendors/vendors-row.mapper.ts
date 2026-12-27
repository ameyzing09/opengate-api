import type {
  Vendor,
  VendorAmcContract,
  VendorServiceLog,
} from '@prisma/client';
import { VendorServiceCategory } from '../../common/enums/vendor.enum.js';
import type {
  VendorAmcContractDomain,
  VendorDomain,
  VendorServiceLogDomain,
} from './vendors.types.js';

export function toVendor(
  row: Vendor & { _count?: { contracts: number } },
): VendorDomain {
  return {
    id: row.id,
    name: row.name,
    serviceCategory: row.serviceCategory as VendorServiceCategory,
    contactPerson: row.contactPerson,
    phone: row.phone,
    email: row.email,
    gstNumber: row.gstNumber,
    isActive: row.isActive,
    activeContractCount: row._count?.contracts ?? 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toContract(
  row: VendorAmcContract & { vendor?: { name: string } },
): VendorAmcContractDomain {
  return {
    id: row.id,
    vendorId: row.vendorId,
    vendorName: row.vendor?.name ?? '',
    contractTitle: row.contractTitle,
    startDate: row.startDate,
    endDate: row.endDate,
    annualCostPaise: row.annualCostPaise,
    serviceFrequency: row.serviceFrequency,
    notes: row.notes,
    isActive: row.isActive,
    createdAt: row.createdAt,
  };
}

export function toServiceLog(row: VendorServiceLog): VendorServiceLogDomain {
  return {
    id: row.id,
    vendorId: row.vendorId,
    contractId: row.contractId,
    servicedAt: row.servicedAt,
    summary: row.summary,
    loggedByUserId: row.loggedByUserId,
    createdAt: row.createdAt,
  };
}
