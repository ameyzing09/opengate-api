import type { AmcAlertSeverity, VendorServiceCategory } from '../../common/enums/vendor.enum.js';

export type VendorDomain = {
  id: string;
  name: string;
  serviceCategory: VendorServiceCategory;
  contactPerson: string;
  phone: string;
  email: string | null;
  gstNumber: string | null;
  isActive: boolean;
  activeContractCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type VendorDto = {
  id: string;
  name: string;
  serviceCategory: VendorServiceCategory;
  contactPerson: string;
  phone: string;
  email: string | null;
  gstNumber: string | null;
  isActive: boolean;
  activeContractCount: number;
  createdAt: string;
  updatedAt: string;
};

export type VendorAmcContractDomain = {
  id: string;
  vendorId: string;
  vendorName: string;
  contractTitle: string;
  startDate: Date;
  endDate: Date;
  annualCostPaise: number;
  serviceFrequency: string;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
};

export type VendorAmcContractDto = {
  id: string;
  vendorId: string;
  contractTitle: string;
  startDate: string;
  endDate: string;
  annualCostPaise: number;
  serviceFrequency: string;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
};

export type AmcAlertDto = {
  id: string;
  vendorId: string;
  vendorName: string;
  contractTitle: string;
  endDate: string;
  daysRemaining: number;
  alertSeverity: AmcAlertSeverity;
};

export type VendorServiceLogDomain = {
  id: string;
  vendorId: string;
  contractId: string | null;
  servicedAt: Date;
  summary: string;
  loggedByUserId: string;
  createdAt: Date;
};

export type VendorServiceLogDto = {
  id: string;
  vendorId: string;
  contractId: string | null;
  servicedAt: string;
  summary: string;
  createdAt: string;
};

export type VendorListFilter = {
  serviceCategory?: VendorServiceCategory;
  q?: string;
};

export type CreateVendorInput = {
  name: string;
  serviceCategory: VendorServiceCategory;
  contactPerson: string;
  phone: string;
  email: string | null;
  gstNumber: string | null;
};

export type UpdateVendorInput = Partial<CreateVendorInput> & {
  isActive?: boolean;
};

export type CreateContractInput = {
  vendorId: string;
  contractTitle: string;
  startDate: Date;
  endDate: Date;
  annualCostPaise: number;
  serviceFrequency: string;
  notes: string | null;
};

export type CreateServiceLogInput = {
  vendorId: string;
  contractId: string | null;
  servicedAt: Date;
  summary: string;
  loggedByUserId: string;
};
