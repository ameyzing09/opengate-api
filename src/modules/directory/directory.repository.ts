import { Injectable } from '@nestjs/common';
import { OccupancyStatus } from '../../common/enums/occupancy-status.enum.js';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { listWhere, toContact, toDetail, toMember, toPet } from './directory-row.mapper.js';
import type {
  CreateEmergencyContactInput,
  CreateMemberInput,
  CreatePetInput,
  DirectoryListFilter,
  FlatDirectoryDetailDomain,
  FlatDirectoryListItemDomain,
  FlatEmergencyContactDomain,
  FlatMemberDomain,
  FlatPetDomain,
  PatchMemberInput,
} from './directory.types.js';

const DETAIL_INCLUDE = {
  members: { orderBy: { createdAt: 'asc' as const } },
  pets: { orderBy: { createdAt: 'asc' as const } },
  emergencyContacts: { orderBy: { createdAt: 'asc' as const } },
} as const;

@Injectable()
export class DirectoryRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async findDetail(flatId: string): Promise<FlatDirectoryDetailDomain | null> {
    const row = await this.prisma.flat.findUnique({
      where: { id: flatId },
      include: DETAIL_INCLUDE,
    });
    return row ? toDetail(row) : null;
  }

  async listFlats(
    filter: DirectoryListFilter,
  ): Promise<FlatDirectoryListItemDomain[]> {
    const rows = await this.prisma.flat.findMany({
      where: listWhere(filter),
      include: {
        _count: {
          select: {
            members: true,
            pets: true,
            tenantLeases: { where: { isActive: true } },
          },
        },
      },
      orderBy: [{ wing: 'asc' }, { flatNumber: 'asc' }],
      take: 500,
    });
    return rows.map((row) => ({
      id: row.id,
      wing: row.wing,
      flatNumber: row.flatNumber,
      occupancyStatus: row.occupancyStatus as OccupancyStatus,
      memberCount: row._count.members,
      petCount: row._count.pets,
      activeTenantCount: row._count.tenantLeases,
    }));
  }

  async createMember(input: CreateMemberInput): Promise<FlatMemberDomain> {
    try {
      return toMember(await this.prisma.flatMember.create({ data: input }));
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findMember(
    flatId: string,
    memberId: string,
  ): Promise<FlatMemberDomain | null> {
    const row = await this.prisma.flatMember.findFirst({
      where: { id: memberId, flatId },
    });
    return row ? toMember(row) : null;
  }

  async updateMember(
    memberId: string,
    patch: PatchMemberInput,
  ): Promise<FlatMemberDomain> {
    return toMember(
      await this.prisma.flatMember.update({
        where: { id: memberId },
        data: patch,
      }),
    );
  }

  async deleteMember(memberId: string): Promise<void> {
    await this.prisma.flatMember.delete({ where: { id: memberId } });
  }

  async createPet(input: CreatePetInput): Promise<FlatPetDomain> {
    try {
      return toPet(await this.prisma.flatPet.create({ data: input }));
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findPet(flatId: string, petId: string): Promise<FlatPetDomain | null> {
    const row = await this.prisma.flatPet.findFirst({
      where: { id: petId, flatId },
    });
    return row ? toPet(row) : null;
  }

  async deletePet(petId: string): Promise<void> {
    await this.prisma.flatPet.delete({ where: { id: petId } });
  }

  async createContact(
    input: CreateEmergencyContactInput,
  ): Promise<FlatEmergencyContactDomain> {
    try {
      return toContact(
        await this.prisma.flatEmergencyContact.create({ data: input }),
      );
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findContact(
    flatId: string,
    contactId: string,
  ): Promise<FlatEmergencyContactDomain | null> {
    const row = await this.prisma.flatEmergencyContact.findFirst({
      where: { id: contactId, flatId },
    });
    return row ? toContact(row) : null;
  }

  async deleteContact(contactId: string): Promise<void> {
    await this.prisma.flatEmergencyContact.delete({ where: { id: contactId } });
  }
}
