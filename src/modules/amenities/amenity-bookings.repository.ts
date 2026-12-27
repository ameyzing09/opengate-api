import { Injectable } from '@nestjs/common';
import type { AmenityBooking, Flat } from '@prisma/client';
import { AmenityBookingStatus } from '../../common/enums/amenity-booking-status.enum.js';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  AmenityBookingDomain,
  CreateBookingInput,
} from './amenities.types.js';

const WITH_FLAT = { flat: true } as const;
type BookingRow = AmenityBooking & { flat: Flat };

function toDomain(
  row: BookingRow,
  viewerFlatId: string | null,
): AmenityBookingDomain {
  return {
    id: row.id,
    amenityId: row.amenityId,
    flatId: row.flatId,
    wing: row.flat.wing,
    flatNumber: row.flat.flatNumber,
    bookedByUserId: row.bookedByUserId,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    purpose: row.purpose,
    status: row.status as AmenityBookingStatus,
    cancelledByUserId: row.cancelledByUserId,
    cancelReason: row.cancelReason,
    createdAt: row.createdAt,
    viewerFlatId,
  };
}

@Injectable()
export class AmenityBookingsRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(
    input: CreateBookingInput,
    viewerFlatId: string | null,
  ): Promise<AmenityBookingDomain> {
    try {
      const row = await this.prisma.amenityBooking.create({
        data: input,
        include: WITH_FLAT,
      });
      return toDomain(row, viewerFlatId);
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(
    id: string,
    viewerFlatId: string | null,
  ): Promise<AmenityBookingDomain | null> {
    const row = await this.prisma.amenityBooking.findUnique({
      where: { id },
      include: WITH_FLAT,
    });
    return row ? toDomain(row, viewerFlatId) : null;
  }

  async listConfirmedOnDay(
    amenityId: string,
    dayStart: Date,
    dayEnd: Date,
    viewerFlatId: string | null,
  ): Promise<AmenityBookingDomain[]> {
    const rows = await this.prisma.amenityBooking.findMany({
      where: {
        amenityId,
        status: AmenityBookingStatus.CONFIRMED,
        startsAt: { lt: dayEnd },
        endsAt: { gt: dayStart },
      },
      include: WITH_FLAT,
      orderBy: { startsAt: 'asc' },
    });
    return rows.map((row) => toDomain(row, viewerFlatId));
  }

  async listByFlat(
    flatId: string,
    viewerFlatId: string | null,
  ): Promise<AmenityBookingDomain[]> {
    const rows = await this.prisma.amenityBooking.findMany({
      where: { flatId },
      include: WITH_FLAT,
      orderBy: { startsAt: 'desc' },
    });
    return rows.map((row) => toDomain(row, viewerFlatId));
  }

  async cancel(
    id: string,
    cancelledByUserId: string,
    cancelReason: string | null,
    viewerFlatId: string | null,
  ): Promise<AmenityBookingDomain | null> {
    const result = await this.prisma.amenityBooking.updateMany({
      where: { id, status: AmenityBookingStatus.CONFIRMED },
      data: {
        status: AmenityBookingStatus.CANCELLED,
        cancelledByUserId,
        cancelReason,
      },
    });
    if (result.count === 0) {
      return null;
    }
    return this.findById(id, viewerFlatId);
  }
}
