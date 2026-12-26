import { Injectable } from '@nestjs/common';
import type { Amenity } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  AmenityDomain,
  CreateAmenityInput,
  UpdateAmenityInput,
} from './amenities.types.js';

function toDomain(row: Amenity): AmenityDomain {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    location: row.location,
    openMinute: row.openMinute,
    closeMinute: row.closeMinute,
    slotDurationMinutes: row.slotDurationMinutes,
    maxBookingHours: row.maxBookingHours,
    maxAdvanceDays: row.maxAdvanceDays,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class AmenitiesRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: CreateAmenityInput): Promise<AmenityDomain> {
    try {
      return toDomain(
        await this.prisma.amenity.create({
          data: {
            name: input.name,
            description: input.description ?? null,
            location: input.location ?? null,
            openMinute: input.openMinute,
            closeMinute: input.closeMinute,
            slotDurationMinutes: input.slotDurationMinutes ?? 60,
            maxBookingHours: input.maxBookingHours ?? 4,
            maxAdvanceDays: input.maxAdvanceDays ?? 30,
          },
        }),
      );
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(id: string): Promise<AmenityDomain | null> {
    const row = await this.prisma.amenity.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async list(includeInactive: boolean): Promise<AmenityDomain[]> {
    const rows = await this.prisma.amenity.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { name: 'asc' },
    });
    return rows.map(toDomain);
  }

  async update(id: string, input: UpdateAmenityInput): Promise<AmenityDomain> {
    try {
      return toDomain(
        await this.prisma.amenity.update({ where: { id }, data: input }),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw error;
      }
      throw mapPrismaError(error) ?? error;
    }
  }
}
