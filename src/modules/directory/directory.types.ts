import type { OccupancyStatus } from '../../common/enums/occupancy-status.enum.js';
import type {
  FlatMemberRelation,
  PetSpecies,
} from '../../common/enums/directory.enum.js';

export type FlatMemberDomain = {
  id: string;
  flatId: string;
  fullName: string;
  relation: FlatMemberRelation;
  phone: string | null;
  isPrimaryContact: boolean;
  isEmergencyContact: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type FlatPetDomain = {
  id: string;
  flatId: string;
  name: string;
  species: PetSpecies;
  breed: string | null;
  vaccinationValidUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type FlatEmergencyContactDomain = {
  id: string;
  flatId: string;
  contactName: string;
  relation: string;
  phone: string;
  createdAt: Date;
  updatedAt: Date;
};

export type FlatDirectoryDetailDomain = {
  id: string;
  wing: string;
  flatNumber: string;
  occupancyStatus: OccupancyStatus;
  members: FlatMemberDomain[];
  pets: FlatPetDomain[];
  emergencyContacts: FlatEmergencyContactDomain[];
};

export type FlatDirectoryListItemDomain = {
  id: string;
  wing: string;
  flatNumber: string;
  occupancyStatus: OccupancyStatus;
  memberCount: number;
  petCount: number;
  activeTenantCount: number;
};

export type FlatMemberDto = {
  id: string;
  fullName: string;
  relation: FlatMemberRelation;
  phone: string | null;
  isPrimaryContact: boolean;
  isEmergencyContact: boolean;
};

export type FlatPetDto = {
  id: string;
  name: string;
  species: PetSpecies;
  breed: string | null;
  vaccinationValidUntil: string | null;
};

export type FlatEmergencyContactDto = {
  id: string;
  contactName: string;
  relation: string;
  phone: string;
};

export type FlatDirectoryDetailDto = {
  id: string;
  wing: string;
  flatNumber: string;
  occupancyStatus: OccupancyStatus;
  members: FlatMemberDto[];
  pets: FlatPetDto[];
  emergencyContacts: FlatEmergencyContactDto[];
};

export type FlatDirectoryListItemDto = {
  id: string;
  wing: string;
  flatNumber: string;
  occupancyStatus: OccupancyStatus;
  memberCount: number;
  petCount: number;
  activeTenantCount: number;
};

export type DirectoryListFilter = {
  wing?: string;
  occupancyStatus?: OccupancyStatus;
  q?: string;
};

export type CreateMemberInput = {
  flatId: string;
  fullName: string;
  relation: FlatMemberRelation;
  phone: string | null;
  isPrimaryContact: boolean;
  isEmergencyContact: boolean;
};

export type PatchMemberInput = {
  fullName?: string;
  relation?: FlatMemberRelation;
  phone?: string | null;
  isPrimaryContact?: boolean;
  isEmergencyContact?: boolean;
};

export type CreatePetInput = {
  flatId: string;
  name: string;
  species: PetSpecies;
  breed: string | null;
  vaccinationValidUntil: Date | null;
};

export type CreateEmergencyContactInput = {
  flatId: string;
  contactName: string;
  relation: string;
  phone: string;
};
