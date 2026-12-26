import { Role } from '../../../common/enums/role.enum.js';
import { RedactedPhone } from '../../../common/domain/redacted-phone.vo.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import {
  buildHelpQrPayload,
  type AttendanceDto,
  type AttendanceRecord,
  type DailyHelpDomain,
  type DailyHelpDto,
} from '../daily-help.types.js';

export function toAttendanceDto(record: AttendanceRecord): AttendanceDto {
  return {
    id: record.id,
    staffId: record.staffId,
    fullName: record.staffName,
    direction: record.direction,
    recordedAt: record.recordedAt.toISOString(),
  };
}

export class DailyHelpRoleMapper extends BaseRoleMapper<
  DailyHelpDomain,
  DailyHelpDto
> {
  mapList(role: Role, items: DailyHelpDomain[]): DailyHelpDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  protected forCommittee(domain: DailyHelpDomain): DailyHelpDto {
    const dto: DailyHelpDto = {
      ...this.base(domain),
      todayLogs: this.logs(domain),
      pinCode: domain.pinCode,
      qrPayload: buildHelpQrPayload(domain.qrCodeToken),
      createdAt: domain.createdAt.toISOString(),
    };
    if (domain.phone) {
      dto.phone = RedactedPhone.from(domain.phone).reveal(true);
    }
    return dto;
  }

  /** Explicit allowlist: no phone, no PIN, no QR token, no resident names. */
  protected forGuard(domain: DailyHelpDomain): DailyHelpDto {
    return this.base(domain);
  }

  protected forResident(domain: DailyHelpDomain): DailyHelpDto {
    return { ...this.base(domain), todayLogs: this.logs(domain) };
  }

  private base(domain: DailyHelpDomain): DailyHelpDto {
    return {
      id: domain.id,
      fullName: domain.fullName,
      role: domain.role,
      isActive: domain.isActive,
      currentStatus: domain.currentStatus,
      linkedFlats: domain.flats.map((f) => ({
        flatId: f.flatId,
        wing: f.wing,
        flatNumber: f.flatNumber,
      })),
    };
  }

  private logs(domain: DailyHelpDomain): NonNullable<DailyHelpDto['todayLogs']> {
    return domain.todayLogs.map((log) => ({
      direction: log.direction,
      recordedAt: log.recordedAt.toISOString(),
    }));
  }
}
