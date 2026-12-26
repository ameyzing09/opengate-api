import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DailyHelpRole } from '../../common/enums/daily-help.enum.js';
import { mapPrismaError } from '../../common/filters/map-prisma-error.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { CreateStaffInput, StaffRecord } from './daily-help.types.js';

const STAFF_INCLUDE = {
  flatLinks: { include: { flat: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.DailyHelpStaffInclude;

type StaffRow = Prisma.DailyHelpStaffGetPayload<{
  include: typeof STAFF_INCLUDE;
}>;

function toRecord(row: StaffRow): StaffRecord {
  return {
    id: row.id,
    fullName: row.fullName,
    role: row.role as DailyHelpRole,
    phone: row.phone,
    pinCode: row.pinCode,
    qrCodeToken: row.qrCodeToken,
    isActive: row.isActive,
    createdAt: row.createdAt,
    flats: row.flatLinks.map((link) => ({
      flatId: link.flatId,
      wing: link.flat.wing,
      flatNumber: link.flat.flatNumber,
    })),
  };
}

@Injectable()
export class DailyHelpRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async createStaff(input: CreateStaffInput): Promise<StaffRecord> {
    try {
      const row = await this.prisma.dailyHelpStaff.create({
        data: {
          fullName: input.fullName,
          role: input.role,
          phone: input.phone ?? null,
          pinCode: input.pinCode,
          qrCodeToken: input.qrCodeToken,
          flatLinks: { create: input.flatIds.map((flatId) => ({ flatId })) },
        },
        include: STAFF_INCLUDE,
      });
      return toRecord(row);
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async findById(id: string): Promise<StaffRecord | null> {
    const row = await this.prisma.dailyHelpStaff.findUnique({
      where: { id },
      include: STAFF_INCLUDE,
    });
    return row ? toRecord(row) : null;
  }

  async findByPin(pinCode: string): Promise<StaffRecord | null> {
    const row = await this.prisma.dailyHelpStaff.findUnique({
      where: { pinCode },
      include: STAFF_INCLUDE,
    });
    return row ? toRecord(row) : null;
  }

  async findByQrToken(qrCodeToken: string): Promise<StaffRecord | null> {
    const row = await this.prisma.dailyHelpStaff.findUnique({
      where: { qrCodeToken },
      include: STAFF_INCLUDE,
    });
    return row ? toRecord(row) : null;
  }

  /** With `flatId`, only staff linked to it — and only that link is returned. */
  async list(flatId?: string): Promise<StaffRecord[]> {
    const rows = await this.prisma.dailyHelpStaff.findMany({
      where: flatId ? { flatLinks: { some: { flatId } } } : {},
      include: flatId
        ? {
            flatLinks: {
              ...STAFF_INCLUDE.flatLinks,
              where: { flatId },
            },
          }
        : STAFF_INCLUDE,
      orderBy: { fullName: 'asc' },
    });
    return rows.map((row) => toRecord(row));
  }

  async linkFlat(staffId: string, flatId: string): Promise<void> {
    try {
      await this.prisma.dailyHelpFlatLink.upsert({
        where: { staffId_flatId: { staffId, flatId } },
        create: { staffId, flatId },
        update: {},
      });
    } catch (error) {
      throw mapPrismaError(error) ?? error;
    }
  }

  async unlinkFlat(staffId: string, flatId: string): Promise<void> {
    await this.prisma.dailyHelpFlatLink.deleteMany({
      where: { staffId, flatId },
    });
  }
}
