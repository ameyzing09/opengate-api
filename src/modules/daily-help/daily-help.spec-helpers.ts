import { vi } from 'vitest';
import {
  AttendanceDirection,
  DailyHelpRole,
} from '../../common/enums/daily-help.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import type { DailyHelpAttendanceRepository } from './daily-help-attendance.repository.js';
import { DailyHelpAttendanceService } from './daily-help-attendance.service.js';
import type { DailyHelpRepository } from './daily-help.repository.js';
import { DailyHelpService } from './daily-help.service.js';
import type { StaffRecord } from './daily-help.types.js';

export const FLAT_A = '11111111-1111-4111-8111-111111111111';
export const FLAT_B = '22222222-2222-4222-8222-222222222222';
export const TOKEN = '33333333-3333-4333-8333-333333333333';
export const KEY = '44444444-4444-4444-8444-444444444444';

export function user(
  role: Role,
  flatId: string | null = null,
): AuthenticatedUser {
  return { id: 'u1', role, flatId, displayName: 'U', preferredLocale: 'en' };
}

export const staff: StaffRecord = {
  id: 's1',
  fullName: 'Sunita',
  role: DailyHelpRole.MAID,
  phone: '+919800000001',
  pinCode: '482910',
  qrCodeToken: TOKEN,
  isActive: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  flats: [{ flatId: FLAT_A, wing: 'B', flatNumber: '304' }],
};

export function setup() {
  const staffRepo = {
    createStaff: vi.fn().mockResolvedValue(staff),
    findById: vi.fn().mockResolvedValue(staff),
    findByPin: vi.fn().mockResolvedValue(staff),
    findByQrToken: vi.fn().mockResolvedValue(staff),
    list: vi.fn().mockResolvedValue([staff]),
    linkFlat: vi.fn().mockResolvedValue(undefined),
    unlinkFlat: vi.fn().mockResolvedValue(undefined),
  };
  const attRepo = {
    findByKey: vi.fn().mockResolvedValue(null),
    record: vi
      .fn()
      .mockImplementation((i: { direction: AttendanceDirection }) =>
        Promise.resolve({
          id: 'a1',
          staffId: 's1',
          staffName: 'Sunita',
          direction: i.direction,
          recordedAt: new Date('2026-01-01T08:00:00Z'),
          clientIdempotencyKey: KEY,
        }),
      ),
    todayEvents: vi.fn().mockResolvedValue(new Map()),
    recentForFlat: vi.fn().mockResolvedValue([]),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const s = staffRepo as unknown as DailyHelpRepository;
  const a = attRepo as unknown as DailyHelpAttendanceRepository;
  return {
    staffRepo,
    attRepo,
    audit,
    service: new DailyHelpService(s, a, audit),
    attendance: new DailyHelpAttendanceService(s, a, audit),
  };
}
