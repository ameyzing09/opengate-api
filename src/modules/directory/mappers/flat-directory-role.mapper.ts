import { ForbiddenException } from '@nestjs/common';
import { OccupancyStatus } from '../../../common/enums/occupancy-status.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type {
  FlatDirectoryDetailDomain,
  FlatDirectoryDetailDto,
  FlatDirectoryListItemDomain,
  FlatDirectoryListItemDto,
  FlatEmergencyContactDomain,
  FlatEmergencyContactDto,
  FlatMemberDomain,
  FlatMemberDto,
  FlatPetDomain,
  FlatPetDto,
} from '../directory.types.js';

function denyRestricted(): never {
  throw new ForbiddenException('Insufficient role for this resource');
}

export class FlatDirectoryRoleMapper extends BaseRoleMapper<
  FlatDirectoryDetailDomain,
  FlatDirectoryDetailDto
> {
  override mapForRole(
    role: Role,
    domain: FlatDirectoryDetailDomain,
  ): FlatDirectoryDetailDto {
    if (role === Role.GUARD || role === Role.TREASURER) {
      denyRestricted();
    }
    return super.mapForRole(role, domain);
  }

  mapList(
    role: Role,
    items: FlatDirectoryListItemDomain[],
  ): FlatDirectoryListItemDto[] {
    return items.map((item) => this.mapListItem(role, item));
  }

  mapListItem(
    role: Role,
    domain: FlatDirectoryListItemDomain,
  ): FlatDirectoryListItemDto {
    this.assertCommittee(role);
    return {
      id: domain.id,
      wing: domain.wing,
      flatNumber: domain.flatNumber,
      occupancyStatus: domain.occupancyStatus,
      memberCount: domain.memberCount,
      petCount: domain.petCount,
      activeTenantCount: domain.activeTenantCount,
    };
  }

  mapMember(role: Role, domain: FlatMemberDomain): FlatMemberDto {
    this.mapForRole(role, stubDetail(domain.flatId));
    return {
      id: domain.id,
      fullName: domain.fullName,
      relation: domain.relation,
      phone: domain.phone,
      isPrimaryContact: domain.isPrimaryContact,
      isEmergencyContact: domain.isEmergencyContact,
    };
  }

  mapPet(role: Role, domain: FlatPetDomain): FlatPetDto {
    this.mapForRole(role, stubDetail(domain.flatId));
    return projectPet(domain);
  }

  mapContact(
    role: Role,
    domain: FlatEmergencyContactDomain,
  ): FlatEmergencyContactDto {
    this.mapForRole(role, stubDetail(domain.flatId));
    return projectContact(domain);
  }

  protected forCommittee(
    domain: FlatDirectoryDetailDomain,
  ): FlatDirectoryDetailDto {
    return projectDetail(domain);
  }

  protected forGuard(): FlatDirectoryDetailDto {
    denyRestricted();
  }

  protected forResident(
    domain: FlatDirectoryDetailDomain,
  ): FlatDirectoryDetailDto {
    return projectDetail(domain);
  }

  private assertCommittee(role: Role): void {
    if (role !== Role.SECRETARY && role !== Role.CHAIRMAN) {
      denyRestricted();
    }
  }
}

function stubDetail(flatId: string): FlatDirectoryDetailDomain {
  return {
    id: flatId,
    wing: '',
    flatNumber: '',
    occupancyStatus: OccupancyStatus.OCCUPIED,
    members: [],
    pets: [],
    emergencyContacts: [],
  };
}

function projectDetail(
  domain: FlatDirectoryDetailDomain,
): FlatDirectoryDetailDto {
  return {
    id: domain.id,
    wing: domain.wing,
    flatNumber: domain.flatNumber,
    occupancyStatus: domain.occupancyStatus,
    members: domain.members.map((member) => ({
      id: member.id,
      fullName: member.fullName,
      relation: member.relation,
      phone: member.phone,
      isPrimaryContact: member.isPrimaryContact,
      isEmergencyContact: member.isEmergencyContact,
    })),
    pets: domain.pets.map(projectPet),
    emergencyContacts: domain.emergencyContacts.map(projectContact),
  };
}

function projectPet(pet: FlatPetDomain): FlatPetDto {
  return {
    id: pet.id,
    name: pet.name,
    species: pet.species,
    breed: pet.breed,
    vaccinationValidUntil: pet.vaccinationValidUntil
      ? pet.vaccinationValidUntil.toISOString()
      : null,
  };
}

function projectContact(
  contact: FlatEmergencyContactDomain,
): FlatEmergencyContactDto {
  return {
    id: contact.id,
    contactName: contact.contactName,
    relation: contact.relation,
    phone: contact.phone,
  };
}
