import { Injectable } from '@nestjs/common';
import type { Flat, Vehicle } from '@prisma/client';
import { VehicleType } from '../../common/enums/vehicle-type.enum.js';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  CreateVehicleInput,
  UpdateVehicleInput,
  VehicleDomain,
} from './vehicles.types.js';

const WITH_FLAT = { flat: true } as const;
const SEARCH_LIMIT = 20;

function toDomain(row: Vehicle & { flat: Flat }): VehicleDomain {
  return {
    id: row.id,
    flatId: row.flatId,
    wing: row.flat.wing,
    flatNumber: row.flat.flatNumber,
    plateNumber: row.plateNumber,
    displayPlate: row.displayPlate,
    vehicleType: row.vehicleType as VehicleType,
    makeModel: row.makeModel,
    stickerNumber: row.stickerNumber,
    isActive: row.isActive,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class VehiclesRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: CreateVehicleInput): Promise<VehicleDomain> {
    try {
      const row = await this.prisma.vehicle.create({
        data: { ...input, makeModel: input.makeModel ?? null },
        include: WITH_FLAT,
      });
      return toDomain(row);
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(id: string): Promise<VehicleDomain | null> {
    const row = await this.prisma.vehicle.findUnique({
      where: { id },
      include: WITH_FLAT,
    });
    return row ? toDomain(row) : null;
  }

  async update(id: string, input: UpdateVehicleInput): Promise<VehicleDomain> {
    const row = await this.prisma.vehicle.update({
      where: { id },
      data: input,
      include: WITH_FLAT,
    });
    return toDomain(row);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.vehicle.delete({ where: { id } });
  }

  async searchByPlate(normalized: string): Promise<VehicleDomain[]> {
    const rows = await this.prisma.vehicle.findMany({
      where: { plateNumber: { contains: normalized }, isActive: true },
      include: WITH_FLAT,
      orderBy: { plateNumber: 'asc' },
      take: SEARCH_LIMIT,
    });
    return rows.map(toDomain);
  }

  async listByFlat(flatId: string): Promise<VehicleDomain[]> {
    const rows = await this.prisma.vehicle.findMany({
      where: { flatId },
      include: WITH_FLAT,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toDomain);
  }
}
