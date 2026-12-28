import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CommitteeOfficeRole } from '../../common/enums/governance.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { HandoverEligibleUsersRepository } from './handover-eligible-users.repository.js';
import { HandoverEligibleUsersService } from './handover-eligible-users.service.js';
import { HandoverTransferRepository } from './handover-transfer.repository.js';
import { HandoverTransferService } from './handover-transfer.service.js';
import { EligibleUserRoleMapper } from './mappers/eligible-user-role.mapper.js';
import type { EligibleUserDomain } from './handover.types.js';

const chairman: AuthenticatedUser = {
  id: 'u-chair',
  role: Role.CHAIRMAN,
  flatId: null,
  displayName: 'C',
  preferredLocale: 'en',
};

const amyTreasurer: EligibleUserDomain = {
  id: 'a',
  displayName: 'Amy',
  role: Role.TREASURER,
  wing: 'B',
  flatNumber: '304',
};
const amySecretary: EligibleUserDomain = {
  id: 'b',
  displayName: 'Amy',
  role: Role.SECRETARY,
  wing: null,
  flatNumber: null,
};
const zoe: EligibleUserDomain = {
  id: 'z',
  displayName: 'Zoe',
  role: Role.CHAIRMAN,
  wing: null,
  flatNumber: null,
};
const aaron: EligibleUserDomain = {
  id: 'r',
  displayName: 'Aaron',
  role: Role.RESIDENT,
  wing: 'A',
  flatNumber: '101',
};
const guard: EligibleUserDomain = {
  id: 'g',
  displayName: 'Guard',
  role: Role.GUARD,
  wing: null,
  flatNumber: null,
};

function eligibleService(found: EligibleUserDomain[]) {
  const users = { listEligible: vi.fn().mockResolvedValue(found) };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  return {
    users,
    audit,
    service: new HandoverEligibleUsersService(
      users as unknown as HandoverEligibleUsersRepository,
      audit,
    ),
  };
}

describe('HandoverTransferService', () => {
  it('chairman transfer audits COMMITTEE_HANDOVER and rejects self-transfer', async () => {
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new HandoverTransferService(
      {
        list: vi.fn(),
        transfer: vi.fn().mockResolvedValue({
          id: 'h1',
          roleTransferred: CommitteeOfficeRole.SECRETARY,
          fromUserId: 'from',
          toUserId: 'to',
          initiatedByUserId: 'u-chair',
          handoverNote: 'AGM',
          effectiveAt: new Date('2026-12-01T00:00:00Z'),
        }),
      } as unknown as HandoverTransferRepository,
      audit,
    );
    const dto = {
      roleTransferred: CommitteeOfficeRole.SECRETARY,
      fromUserId: 'from',
      toUserId: 'to',
      handoverNote: 'AGM',
    };
    await service.transfer(chairman, dto);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'COMMITTEE_HANDOVER' }),
    );
    await expect(
      service.transfer(chairman, { ...dto, fromUserId: 'same', toUserId: 'same' }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('HandoverEligibleUsersService', () => {
  it('sorts committee first, then displayName, and drops guards', async () => {
    const { service, audit } = eligibleService([
      aaron,
      guard,
      zoe,
      amySecretary,
      amyTreasurer,
    ]);
    await expect(service.list(chairman)).resolves.toEqual([
      { id: 'a', displayName: 'Amy', role: Role.TREASURER, flatLabel: 'B-304' },
      { id: 'b', displayName: 'Amy', role: Role.SECRETARY, flatLabel: null },
      { id: 'z', displayName: 'Zoe', role: Role.CHAIRMAN, flatLabel: null },
      { id: 'r', displayName: 'Aaron', role: Role.RESIDENT, flatLabel: 'A-101' },
    ]);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'HANDOVER_ELIGIBLE_USERS_VIEWED',
        resource: 'handover/eligible-users',
        metadata: { count: 4 },
      }),
    );
  });

  it('rejects secretary, treasurer, resident, and guard before querying', async () => {
    const { service, users } = eligibleService([]);
    for (const role of [Role.SECRETARY, Role.TREASURER, Role.RESIDENT, Role.GUARD]) {
      await expect(service.list({ ...chairman, role })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    }
    expect(users.listEligible).not.toHaveBeenCalled();
  });

  it('projects only the allowlist for the chairman viewer', () => {
    const mapper = new EligibleUserRoleMapper();
    const dto = mapper.mapForRole(Role.CHAIRMAN, amyTreasurer);
    expect(Object.keys(dto).sort()).toEqual([
      'displayName',
      'flatLabel',
      'id',
      'role',
    ]);
    expect(JSON.stringify(dto)).not.toMatch(/phone|email|passwordHash|identifier|kyc/i);
    for (const role of [Role.SECRETARY, Role.TREASURER, Role.RESIDENT, Role.GUARD]) {
      expect(() => mapper.mapForRole(role, amyTreasurer)).toThrow(ForbiddenException);
    }
  });
});

describe('HandoverEligibleUsersRepository', () => {
  it('selects id, displayName, role, and flat label columns only', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const repo = new HandoverEligibleUsersRepository({
      user: { findMany },
    } as unknown as PrismaService);
    await repo.listEligible();
    expect(findMany).toHaveBeenCalledWith({
      where: {
        role: {
          in: [Role.CHAIRMAN, Role.SECRETARY, Role.TREASURER, Role.RESIDENT],
        },
      },
      select: {
        id: true,
        displayName: true,
        role: true,
        flat: { select: { wing: true, flatNumber: true } },
      },
    });
  });
});
