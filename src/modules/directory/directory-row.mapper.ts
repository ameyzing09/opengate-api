import type {
  Flat,
  FlatEmergencyContact,
  FlatMember,
  FlatPet,
  Prisma,
} from '@prisma/client';
import {
  FlatMemberRelation,
  PetSpecies,
} from '../../common/enums/directory.enum.js';
import { OccupancyStatus } from '../../common/enums/occupancy-status.enum.js';
import type {
  DirectoryListFilter,
  FlatDirectoryDetailDomain,
  FlatEmergencyContactDomain,
  FlatMemberDomain,
  FlatPetDomain,
} from './directory.types.js';

export function listWhere(filter: DirectoryListFilter): Prisma.FlatWhereInput {
  const where: Prisma.FlatWhereInput = {};
  if (filter.wing) {
    where.wing = filter.wing;
  }
  if (filter.occupancyStatus) {
    where.occupancyStatus = filter.occupancyStatus;
  }
  if (filter.q) {
    where.OR = [
      { wing: { contains: filter.q, mode: 'insensitive' } },
      { flatNumber: { contains: filter.q, mode: 'insensitive' } },
      {
        members: {
          some: { fullName: { contains: filter.q, mode: 'insensitive' } },
        },
      },
    ];
  }
  return where;
}

export function toDetail(
  row: Flat & {
    members: FlatMember[];
    pets: FlatPet[];
    emergencyContacts: FlatEmergencyContact[];
  },
): FlatDirectoryDetailDomain {
  return {
    id: row.id,
    wing: row.wing,
    flatNumber: row.flatNumber,
    occupancyStatus: row.occupancyStatus as OccupancyStatus,
    members: row.members.map(toMember),
    pets: row.pets.map(toPet),
    emergencyContacts: row.emergencyContacts.map(toContact),
  };
}

export function toMember(row: FlatMember): FlatMemberDomain {
  return {
    id: row.id,
    flatId: row.flatId,
    fullName: row.fullName,
    relation: row.relation as FlatMemberRelation,
    phone: row.phone,
    isPrimaryContact: row.isPrimaryContact,
    isEmergencyContact: row.isEmergencyContact,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toPet(row: FlatPet): FlatPetDomain {
  return {
    id: row.id,
    flatId: row.flatId,
    name: row.name,
    species: row.species as PetSpecies,
    breed: row.breed,
    vaccinationValidUntil: row.vaccinationValidUntil,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toContact(
  row: FlatEmergencyContact,
): FlatEmergencyContactDomain {
  return {
    id: row.id,
    flatId: row.flatId,
    contactName: row.contactName,
    relation: row.relation,
    phone: row.phone,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
