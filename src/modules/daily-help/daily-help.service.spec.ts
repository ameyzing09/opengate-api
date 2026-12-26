import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DailyHelpRole } from '../../common/enums/daily-help.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  FLAT_A,
  FLAT_B,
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

  it('lets a resident link only their own flat', async () => {
    const { service, staffRepo } = setup();
    await service.linkFlat(user(Role.RESIDENT, FLAT_A), 's1', FLAT_A);
    expect(staffRepo.linkFlat).toHaveBeenCalledWith('s1', FLAT_A);
    await expect(
      service.linkFlat(user(Role.RESIDENT, FLAT_A), 's1', FLAT_B),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.unlinkFlat(user(Role.RESIDENT, FLAT_A), 's1', FLAT_B),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('committee may link any flat; unknown staff is 404', async () => {
    const { service, staffRepo } = setup();
    await service.linkFlat(user(Role.CHAIRMAN), 's1', FLAT_B);
    staffRepo.findById.mockResolvedValue(null);
    await expect(
      service.unlinkFlat(user(Role.CHAIRMAN), 'nope', FLAT_B),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
