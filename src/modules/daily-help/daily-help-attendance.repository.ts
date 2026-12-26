import { Injectable } from '@nestjs/common';
import type { DailyHelpAttendance, DailyHelpStaff } from '@prisma/client';
import { AttendanceDirection } from '../../common/enums/daily-help.enum.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  AttendanceEvent,
  AttendanceRecord,
} from './daily-help.types.js';

type Row = DailyHelpAttendance & { staff: Pick<DailyHelpStaff, 'fullName'> };

function toRecord(row: Row): AttendanceRecord {
  return {
    id: row.id,
    staffId: row.staffId,
    staffName: row.staff.fullName,
    direction: row.direction as AttendanceDirection,
    recordedAt: row.recordedAt,
    clientIdempotencyKey: row.clientIdempotencyKey,
  };
}

const WITH_STAFF = { staff: { select: { fullName: true } } } as const;

@Injectable()
export class DailyHelpAttendanceRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async findByKey(key: string): Promise<AttendanceRecord | null> {
    const row = await this.prisma.dailyHelpAttendance.findUnique({
      where: { clientIdempotencyKey: key },
      include: WITH_STAFF,
    });
    return row ? toRecord(row) : null;
  }

  async record(input: {
    staffId: string;
    direction: AttendanceDirection;
    guardId: string;
    clientIdempotencyKey: string;
  }): Promise<AttendanceRecord> {
    const row = await this.prisma.dailyHelpAttendance.create({
      data: {
        staffId: input.staffId,
        direction: input.direction,
        recordedByGuardId: input.guardId,
        clientIdempotencyKey: input.clientIdempotencyKey,
      },
      include: WITH_STAFF,
    });
    return toRecord(row);
  }

  /** Today's events grouped per staff, oldest first. */
  async todayEvents(
    staffIds: string[],
    since: Date,
  ): Promise<Map<string, AttendanceEvent[]>> {
    const rows = await this.prisma.dailyHelpAttendance.findMany({
      where: { staffId: { in: staffIds }, recordedAt: { gte: since } },
      orderBy: { recordedAt: 'asc' },
    });
    const grouped = new Map<string, AttendanceEvent[]>();
    for (const row of rows) {
      const list = grouped.get(row.staffId) ?? [];
      list.push({
        direction: row.direction as AttendanceDirection,
        recordedAt: row.recordedAt,
      });
      grouped.set(row.staffId, list);
    }
    return grouped;
  }

  async recentForFlat(flatId: string, limit: number): Promise<AttendanceRecord[]> {
    const rows = await this.prisma.dailyHelpAttendance.findMany({
      where: { staff: { flatLinks: { some: { flatId } } } },
      include: WITH_STAFF,
      orderBy: { recordedAt: 'desc' },
      take: limit,
    });
    return rows.map(toRecord);
  }
}
