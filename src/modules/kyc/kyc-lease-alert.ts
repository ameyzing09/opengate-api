import { LeaseAlertSeverity } from '../../common/enums/kyc.enum.js';
import type { LeaseAlertDto, TenantLeaseDomain } from './kyc.types.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function clampWithinDays(value: number | undefined): number {
  const raw = value ?? 30;
  return Math.min(180, Math.max(1, raw));
}

export function istDateOnly(now = new Date()): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return new Date(`${ist.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export function addUtcDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * DAY_MS);
}

export function toLeaseAlert(
  lease: TenantLeaseDomain,
  today: Date,
): LeaseAlertDto {
  const end = Date.UTC(
    lease.leaseEndDate.getUTCFullYear(),
    lease.leaseEndDate.getUTCMonth(),
    lease.leaseEndDate.getUTCDate(),
  );
  const daysRemaining = Math.round((end - today.getTime()) / DAY_MS);
  return {
    id: lease.id,
    flatId: lease.flatId,
    wing: lease.wing,
    flatNumber: lease.flatNumber,
    tenantFullName: lease.tenantFullName,
    leaseEndDate: lease.leaseEndDate.toISOString().slice(0, 10),
    daysRemaining,
    alertSeverity:
      daysRemaining < 0
        ? LeaseAlertSeverity.EXPIRED
        : LeaseAlertSeverity.EXPIRING_SOON,
    verificationStatus: lease.verificationStatus,
  };
}
