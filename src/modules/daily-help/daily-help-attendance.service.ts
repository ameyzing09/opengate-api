import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AttendanceDirection } from '../../common/enums/daily-help.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { startOfToday } from '../gate/gate-date.util.js';
import { DailyHelpAttendanceRepository } from './daily-help-attendance.repository.js';
import { DailyHelpRepository } from './daily-help.repository.js';
import type { AttendanceDto, StaffRecord } from './daily-help.types.js';
import type { CheckInOutDto } from './dto/daily-help.dto.js';
import { toAttendanceDto } from './mappers/daily-help-role.mapper.js';

const QR_PREFIX = 'OPENGATE:HELP:';
const PIN_PATTERN = /^\d{6}$/;
const FEED_LIMIT = 50;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class DailyHelpAttendanceService {
  constructor(
    private readonly staffRepository: DailyHelpRepository,
    private readonly attendanceRepository: DailyHelpAttendanceRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async checkInOut(
    guard: AuthenticatedUser,
    dto: CheckInOutDto,
  ): Promise<AttendanceDto> {
    const replay = await this.attendanceRepository.findByKey(
      dto.clientIdempotencyKey,
    );
    if (replay) {
      return toAttendanceDto(replay);
    }
    const staff = await this.resolveStaff(dto.pinOrQrToken);
    const direction = dto.direction ?? (await this.nextDirection(staff.id));
    try {
      const saved = await this.attendanceRepository.record({
        staffId: staff.id,
        direction,
        guardId: guard.id,
        clientIdempotencyKey: dto.clientIdempotencyKey,
      });
      await this.audit.record({
        actorId: guard.id,
        action: 'DAILY_HELP_ATTENDANCE',
        resource: `daily-help/${staff.id}`,
        metadata: { staffId: staff.id, direction },
      });
      return toAttendanceDto(saved);
    } catch (error) {
      return this.replayOrThrow(error, dto.clientIdempotencyKey);
    }
  }

  async myFlatLogs(user: AuthenticatedUser): Promise<AttendanceDto[]> {
    if (!user.flatId) {
      throw new ForbiddenException('Resident has no assigned flat');
    }
    const rows = await this.attendanceRepository.recentForFlat(
      user.flatId,
      FEED_LIMIT,
    );
    return rows.map(toAttendanceDto);
  }

  private async replayOrThrow(error: unknown, key: string): Promise<AttendanceDto> {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const existing = await this.attendanceRepository.findByKey(key);
      if (existing) {
        return toAttendanceDto(existing);
      }
    }
    throw error;
  }

  private async resolveStaff(value: string): Promise<StaffRecord> {
    const trimmed = value.trim();
    let staff: StaffRecord | null = null;
    if (PIN_PATTERN.test(trimmed)) {
      staff = await this.staffRepository.findByPin(trimmed);
    } else if (trimmed.startsWith(QR_PREFIX)) {
      const token = trimmed.slice(QR_PREFIX.length);
      staff = UUID_PATTERN.test(token)
        ? await this.staffRepository.findByQrToken(token)
        : null;
    }
    if (!staff?.isActive) {
      throw new NotFoundException('Invalid or inactive daily help credential');
    }
    return staff;
  }

  private async nextDirection(staffId: string): Promise<AttendanceDirection> {
    const events = await this.attendanceRepository.todayEvents(
      [staffId],
      startOfToday(),
    );
    const last = events.get(staffId)?.at(-1);
    return last?.direction === AttendanceDirection.IN
      ? AttendanceDirection.OUT
      : AttendanceDirection.IN;
  }
}
