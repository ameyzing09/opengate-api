import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  AttendanceDirection,
  DailyHelpRole,
} from '../../common/enums/daily-help.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  FLAT_A,
  FLAT_B,
  KEY,
  staff,
  TOKEN,
  setup,
  user,
} from './daily-help.spec-helpers.js';

describe('DailyHelpService', () => {
  it('creates audits, and returns PIN + QR to committee', async () => {
    const { service, audit } = setup();
    const dto = await service.create(user(Role.SECRETARY), {
      fullName: 'Sunita',
      role: DailyHelpRole.MAID,
    });
    expect(dto.pinCode).toBe('482910');
    expect(dto.qrPayload).toBe(`OPENGATE:HELP:${TOKEN}`);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DAILY_HELP_CREATED' }),
    );
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('482910');
  });

  it('guards see no phone, PIN, QR or resident names', async () => {
    const { service } = setup();
    const [item] = await service.list(user(Role.GUARD));
    expect(Object.keys(item ?? {}).sort()).toEqual(
      [
        'currentStatus',
        'fullName',
        'id',
        'isActive',
        'linkedFlats',
        'role',
      ].sort(),
    );
    expect(JSON.stringify(item)).not.toMatch(/482910|9800000001|OPENGATE/);
  });

  it('residents list only their flat and get no PIN/phone', async () => {
    const { service, staffRepo } = setup();
    const [item] = await service.list(user(Role.RESIDENT, FLAT_A));
    expect(staffRepo.list).toHaveBeenCalledWith(FLAT_A);
    expect(item).toHaveProperty('todayLogs');
    expect(item).not.toHaveProperty('pinCode');
    expect(item).not.toHaveProperty('phone');
  });

  it('403 for a resident without a flat', async () => {
    const { service } = setup();
    await expect(service.list(user(Role.RESIDENT))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('residents cannot link flats; may unlink only staff linked to their flat', async () => {
    const { service, staffRepo } = setup();
    await expect(
      service.linkFlat(user(Role.RESIDENT, FLAT_A), 's1', FLAT_A),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(staffRepo.linkFlat).not.toHaveBeenCalled();
    await service.unlinkFlat(user(Role.RESIDENT, FLAT_A), 's1', FLAT_A);
    expect(staffRepo.unlinkFlat).toHaveBeenCalledWith('s1', FLAT_A);
    await expect(
      service.linkFlat(user(Role.RESIDENT, FLAT_A), 's1', FLAT_B),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.unlinkFlat(user(Role.RESIDENT, FLAT_A), 's1', FLAT_B),
    ).rejects.toBeInstanceOf(ForbiddenException);
    staffRepo.findById.mockResolvedValue({
      ...staff,
      flats: [{ flatId: FLAT_B, wing: 'A', flatNumber: '101' }],
    });
    await expect(
      service.unlinkFlat(user(Role.RESIDENT, FLAT_A), 's1', FLAT_A),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('committee may link any flat; unknown staff is 404', async () => {
    const { service, staffRepo } = setup();
    await service.linkFlat(user(Role.CHAIRMAN), 's1', FLAT_B);
    staffRepo.findById.mockResolvedValue(null);
    await expect(
      service.unlinkFlat(user(Role.CHAIRMAN), 'nope', FLAT_B),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('register staff then guard IN/OUT toggle and idempotent attendance', async () => {
    const { service, attendance, attRepo } = setup();
    const registered = await service.create(user(Role.SECRETARY), {
      fullName: 'Sunita',
      role: DailyHelpRole.MAID,
    });
    expect(registered.pinCode).toMatch(/^\d{6}$/);
    expect(registered.qrPayload).toBe(`OPENGATE:HELP:${TOKEN}`);

    const first = await attendance.checkInOut(user(Role.GUARD), {
      pinOrQrToken: registered.pinCode!,
      clientIdempotencyKey: KEY,
    });
    expect(first.direction).toBe(AttendanceDirection.IN);

    attRepo.todayEvents.mockResolvedValue(
      new Map([
        ['s1', [{ direction: AttendanceDirection.IN, recordedAt: new Date() }]],
      ]),
    );
    const second = await attendance.checkInOut(user(Role.GUARD), {
      pinOrQrToken: registered.qrPayload!,
      clientIdempotencyKey: '55555555-5555-4555-8555-555555555555',
    });
    expect(second.direction).toBe(AttendanceDirection.OUT);

    attRepo.findByKey.mockResolvedValue({
      id: first.id,
      staffId: 's1',
      staffName: 'Sunita',
      direction: AttendanceDirection.IN,
      recordedAt: new Date(),
      clientIdempotencyKey: KEY,
    });
    await attendance.checkInOut(user(Role.GUARD), {
      pinOrQrToken: registered.pinCode!,
      clientIdempotencyKey: KEY,
    });
    expect(attRepo.record).toHaveBeenCalledTimes(2);
  });

  it('resident logs and lists are scoped to their own flat', async () => {
    const { service, attendance, staffRepo, attRepo } = setup();
    attRepo.todayEvents.mockResolvedValue(
      new Map([
        ['s1', [{ direction: AttendanceDirection.IN, recordedAt: new Date() }]],
      ]),
    );
    const listed = await service.list(user(Role.RESIDENT, FLAT_A));
    expect(staffRepo.list).toHaveBeenCalledWith(FLAT_A);
    expect(listed[0]?.todayLogs).toHaveLength(1);

    await attendance.myFlatLogs(user(Role.RESIDENT, FLAT_A));
    expect(attRepo.recentForFlat).toHaveBeenCalledWith(FLAT_A, 50);
    expect(attRepo.recentForFlat).not.toHaveBeenCalledWith(FLAT_B, 50);
  });
});
