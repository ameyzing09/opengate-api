import { randomInt, randomUUID } from 'node:crypto';
import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AttendanceDirection } from '../../common/enums/daily-help.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { startOfToday } from '../gate/gate-date.util.js';
import { DailyHelpAttendanceRepository } from './daily-help-attendance.repository.js';
import { DailyHelpRepository } from './daily-help.repository.js';
import type {
  DailyHelpDomain,
  DailyHelpDto,
  StaffRecord,
} from './daily-help.types.js';
import type { CreateDailyHelpDto } from './dto/daily-help.dto.js';
import { DailyHelpRoleMapper } from './mappers/daily-help-role.mapper.js';

const MAX_PIN_ATTEMPTS = 8;

export function generatePin(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

@Injectable()
export class DailyHelpService {
  private readonly mapper = new DailyHelpRoleMapper();

  constructor(
    private readonly staffRepository: DailyHelpRepository,
    private readonly attendanceRepository: DailyHelpAttendanceRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async create(
    user: AuthenticatedUser,
    dto: CreateDailyHelpDto,
  ): Promise<DailyHelpDto> {
    const staff = await this.createWithUniquePin(dto);
    await this.audit.record({
      actorId: user.id,
      action: 'DAILY_HELP_CREATED',
      resource: `daily-help/${staff.id}`,
      metadata: { staffId: staff.id, flatCount: staff.flats.length },
    });
    return this.mapper.mapForRole(user.role, this.withStatus(staff, []));
  }

  async list(user: AuthenticatedUser): Promise<DailyHelpDto[]> {
    let flatId: string | undefined;
    if (user.role === Role.RESIDENT) {
      if (!user.flatId) {
        throw new ForbiddenException('Resident has no assigned flat');
      }
      flatId = user.flatId;
    }
    const staff = await this.staffRepository.list(flatId);
    const events = await this.attendanceRepository.todayEvents(
      staff.map((s) => s.id),
      startOfToday(),
    );
    const domains = staff.map((s) => this.withStatus(s, events.get(s.id) ?? []));
    return this.mapper.mapList(user.role, domains);
  }

  async linkFlat(
    user: AuthenticatedUser,
    staffId: string,
    flatId: string,
  ): Promise<void> {
    if (user.role === Role.RESIDENT) {
      throw new ForbiddenException('Only committee may link daily help to flats');
    }
    await this.assertMayManageFlat(user, staffId, flatId);
    await this.staffRepository.linkFlat(staffId, flatId);
    await this.auditLink('DAILY_HELP_FLAT_LINKED', user, staffId, flatId);
  }

  async unlinkFlat(
    user: AuthenticatedUser,
    staffId: string,
    flatId: string,
  ): Promise<void> {
    await this.assertMayManageFlat(user, staffId, flatId);
    await this.staffRepository.unlinkFlat(staffId, flatId);
    await this.auditLink('DAILY_HELP_FLAT_UNLINKED', user, staffId, flatId);
  }

  private async assertMayManageFlat(
    user: AuthenticatedUser,
    staffId: string,
    flatId: string,
  ): Promise<void> {
    if (user.role === Role.RESIDENT) {
      if (user.flatId !== flatId) {
        throw new ForbiddenException('Residents may only manage their own flat');
      }
      const staff = await this.staffRepository.findById(staffId);
      if (!staff?.flats.some((link) => link.flatId === user.flatId)) {
        throw new NotFoundException('Daily help not found');
      }
      return;
    }
    if (!(await this.staffRepository.findById(staffId))) {
      throw new NotFoundException('Daily help not found');
    }
  }

  private auditLink(
    action: string,
    user: AuthenticatedUser,
    staffId: string,
    flatId: string,
  ): Promise<void> {
    return this.audit.record({
      actorId: user.id,
      action,
      resource: `daily-help/${staffId}`,
      metadata: { staffId, flatId },
    });
  }

  private async createWithUniquePin(dto: CreateDailyHelpDto): Promise<StaffRecord> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.staffRepository.createStaff({
          fullName: dto.fullName,
          role: dto.role,
          phone: dto.phone,
          pinCode: generatePin(),
          qrCodeToken: randomUUID(),
          flatIds: [...new Set(dto.flatIds ?? [])],
        });
      } catch (error) {
        const collision =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002';
        if (!collision || attempt >= MAX_PIN_ATTEMPTS) {
          throw error;
        }
      }
    }
  }

  private withStatus(
    staff: StaffRecord,
    events: DailyHelpDomain['todayLogs'],
  ): DailyHelpDomain {
    const last = events[events.length - 1];
    return {
      ...staff,
      todayLogs: events,
      currentStatus: last?.direction ?? AttendanceDirection.OUT,
    };
  }
}
