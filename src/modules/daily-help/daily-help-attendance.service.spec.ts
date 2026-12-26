import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AttendanceDirection } from '../../common/enums/daily-help.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  FLAT_A,
  KEY,
  TOKEN,
  setup,
  staff,
  user,
} from './daily-help.spec-helpers.js';

describe('DailyHelpAttendanceService', () => {
  it('toggles to IN on first scan by PIN and audits', async () => {
    const { attendance, audit } = setup();
    const res = await attendance.checkInOut(user(Role.GUARD), {
      pinOrQrToken: '482910',
      clientIdempotencyKey: KEY,
    });
    expect(res.direction).toBe(AttendanceDirection.IN);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DAILY_HELP_ATTENDANCE' }),
    );
  });

  it('toggles to OUT after an IN and resolves QR payloads', async () => {
    const { attendance, attRepo, staffRepo } = setup();
    attRepo.todayEvents.mockResolvedValue(
      new Map([
        ['s1', [{ direction: AttendanceDirection.IN, recordedAt: new Date() }]],
      ]),
    );
    const res = await attendance.checkInOut(user(Role.GUARD), {
      pinOrQrToken: `OPENGATE:HELP:${TOKEN}`,
      clientIdempotencyKey: KEY,
    });
    expect(res.direction).toBe(AttendanceDirection.OUT);
    expect(staffRepo.findByQrToken).toHaveBeenCalledWith(TOKEN);
  });

  it('honours an explicit direction', async () => {
    const { attendance } = setup();
    const res = await attendance.checkInOut(user(Role.GUARD), {
      pinOrQrToken: '482910',
      clientIdempotencyKey: KEY,
      direction: AttendanceDirection.OUT,
    });
    expect(res.direction).toBe(AttendanceDirection.OUT);
  });

  it('is idempotent by key (replay writes nothing)', async () => {
    const { attendance, attRepo } = setup();
    attRepo.findByKey.mockResolvedValue({
      id: 'a0',
      staffId: 's1',
      staffName: 'Sunita',
      direction: AttendanceDirection.IN,
      recordedAt: new Date(),
      clientIdempotencyKey: KEY,
    });
    const res = await attendance.checkInOut(user(Role.GUARD), {
      pinOrQrToken: '482910',
      clientIdempotencyKey: KEY,
    });
    expect(res.id).toBe('a0');
    expect(attRepo.record).not.toHaveBeenCalled();
  });

  it.each(['abc', '12345', 'OPENGATE:HELP:not-a-uuid'])(
    '404 for invalid credential %s (no DB lookup with junk)',
    async (value) => {
      const { attendance, staffRepo } = setup();
      await expect(
        attendance.checkInOut(user(Role.GUARD), {
          pinOrQrToken: value,
          clientIdempotencyKey: KEY,
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(staffRepo.findByQrToken).not.toHaveBeenCalled();
    },
  );

  it('404 for inactive staff', async () => {
    const { attendance, staffRepo } = setup();
    staffRepo.findByPin.mockResolvedValue({ ...staff, isActive: false });
    await expect(
      attendance.checkInOut(user(Role.GUARD), {
        pinOrQrToken: '482910',
        clientIdempotencyKey: KEY,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('my-flat logs require a flat', async () => {
    const { attendance, attRepo } = setup();
    await expect(
      attendance.myFlatLogs(user(Role.RESIDENT)),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await attendance.myFlatLogs(user(Role.RESIDENT, FLAT_A));
    expect(attRepo.recentForFlat).toHaveBeenCalledWith(FLAT_A, 50);
  });
});
