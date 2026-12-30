import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { DailyHelpRole } from '../../common/enums/daily-help.enum.js';
import type { VehicleType } from '../../common/enums/vehicle-type.enum.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { formatDisplayPlate } from '../vehicles/plate.util.js';
import type { OnboardingDb } from './onboarding-db.js';

@Injectable()
export class ImportRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async createAmenity(
    input: {
      name: string;
      description?: string;
      location?: string;
      openMinute: number;
      closeMinute: number;
    },
    client: OnboardingDb,
  ): Promise<void> {
    await client.amenity.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        location: input.location ?? null,
        openMinute: input.openMinute,
        closeMinute: input.closeMinute,
      },
    });
  }

  async createVehicle(
    input: {
      flatId: string;
      plateNumber: string;
      vehicleType: VehicleType;
      makeModel: string | null;
      stickerNumber: string | null;
    },
    client: OnboardingDb = this.prisma,
  ): Promise<boolean> {
    try {
      await client.vehicle.create({
        data: {
          ...input,
          displayPlate: formatDisplayPlate(input.plateNumber),
        },
      });
      return true;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return false;
      }
      throw error;
    }
  }

  async createDailyHelp(input: {
    fullName: string;
    role: DailyHelpRole;
    phone: string | null;
    pinCode: string;
    flatId: string;
  }): Promise<{ id: string; qrCodeToken: string; pinCode: string }> {
    const qrCodeToken = randomUUID();
    const row = await this.prisma.dailyHelpStaff.create({
      data: {
        fullName: input.fullName,
        role: input.role,
        phone: input.phone,
        pinCode: input.pinCode,
        qrCodeToken,
        flatLinks: { create: [{ flatId: input.flatId }] },
      },
    });
    return { id: row.id, qrCodeToken: row.qrCodeToken, pinCode: row.pinCode };
  }

  async countDailyHelp(): Promise<number> {
    return this.prisma.dailyHelpStaff.count({ where: { isActive: true } });
  }
}
