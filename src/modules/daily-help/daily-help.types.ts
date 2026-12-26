import {
  AttendanceDirection,
  DailyHelpRole,
} from '../../common/enums/daily-help.enum.js';

export type LinkedFlat = { flatId: string; wing: string; flatNumber: string };

export type StaffRecord = {
  id: string;
  fullName: string;
  role: DailyHelpRole;
  phone: string | null;
  pinCode: string;
  qrCodeToken: string;
  isActive: boolean;
  createdAt: Date;
  flats: LinkedFlat[];
};

export type AttendanceEvent = {
  direction: AttendanceDirection;
  recordedAt: Date;
};

export type AttendanceRecord = AttendanceEvent & {
  id: string;
  staffId: string;
  staffName: string;
  clientIdempotencyKey: string;
};

export type DailyHelpDomain = StaffRecord & {
  currentStatus: AttendanceDirection;
  todayLogs: AttendanceEvent[];
};

export type CreateStaffInput = {
  fullName: string;
  role: DailyHelpRole;
  phone?: string;
  pinCode: string;
  qrCodeToken: string;
  flatIds: string[];
};

export type DailyHelpDto = {
  id: string;
  fullName: string;
  role: DailyHelpRole;
  isActive: boolean;
  currentStatus: AttendanceDirection;
  linkedFlats: LinkedFlat[];
  todayLogs?: { direction: AttendanceDirection; recordedAt: string }[];
  phone?: string;
  pinCode?: string;
  qrPayload?: string;
  createdAt?: string;
};

export type AttendanceDto = {
  id: string;
  staffId: string;
  fullName: string;
  direction: AttendanceDirection;
  recordedAt: string;
};

export function buildHelpQrPayload(token: string): string {
  return `OPENGATE:HELP:${token}`;
}
