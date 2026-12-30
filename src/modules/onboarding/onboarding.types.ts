import type { OccupancyStatus } from '../../common/enums/occupancy-status.enum.js';
import type {
  InviteResidentType,
  RegistrationRequestStatus,
  RegistrationResidentType,
} from '../../common/enums/onboarding.enum.js';
import type { Role } from '../../common/enums/role.enum.js';

export type SocietyConfigRecord = {
  id: string;
  societyName: string;
  societyCode: string;
  registrationNumber: string | null;
  address: string | null;
  publicBaseUrl: string;
  defaultLocale: string;
  gateNames: string[];
  selfRegistrationEnabled: boolean;
  isBootstrapped: boolean;
  bootstrappedAt: Date | null;
  bootstrappedByUserId: string | null;
};

export type SocietyInfoDto = {
  isBootstrapped: boolean;
  societyName?: string;
  societyCode?: string;
  defaultLocale: string;
  minMobileVersion: string;
  selfRegistrationEnabled: boolean;
};

export type FlatStructureWingDto = { wing: string; flatNumbers: string[] };

export type RegistrationRequestDomain = {
  id: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  displayName: string;
  phone: string | null;
  email: string | null;
  passwordHash: string;
  residentType: RegistrationResidentType;
  status: RegistrationRequestStatus;
  rejectionReason: string | null;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
};

export type RegistrationRequestDto = {
  id: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  displayName: string;
  phone: string | null;
  email: string | null;
  residentType: RegistrationResidentType;
  status: RegistrationRequestStatus;
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

export type FamilyInviteDomain = {
  id: string;
  flatId: string;
  maxUses: number;
  usesCount: number;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
};

export type FamilyInviteDto = {
  id: string;
  maxUses: number;
  usesCount: number;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
};

export type CreatedUserRecord = {
  id: string;
  email: string | null;
  displayName: string;
  passwordHash: string;
  role: Role;
  flatId: string | null;
  preferredLocale: string;
};

export type FlatInviteRecord = {
  id: string;
  flatId: string;
  codeHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  residentType: InviteResidentType;
};

export type FamilyInviteRecord = FamilyInviteDomain & { codeHash: string };

export type OccupancyUpdate = {
  flatId: string;
  occupancyStatus: OccupancyStatus;
};
