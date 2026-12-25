import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { GateEntryStatus } from '../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../common/enums/gate-entry-type.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { GateDecisionService } from './gate-decision.service.js';
import type { GateRepository } from './gate.repository.js';

describe('GateDecisionService', () => {
  const audit = { record: vi.fn().mockResolvedValue(undefined) };

  it('denies decision when entry flat mismatches resident', async () => {
    const gateRepository = {
      findEntryById: vi.fn().mockResolvedValue({
        id: 'e1',
        flatId: 'flat-other',
        status: GateEntryStatus.PENDING,
        entryType: GateEntryType.VISITOR,
      }),
    } as unknown as GateRepository;
    const service = new GateDecisionService(gateRepository, audit);
    await expect(
      service.decide(
        {
          id: 'r1',
          role: Role.RESIDENT,
          flatId: 'flat-mine',
          displayName: 'R',
          preferredLocale: 'en',
        },
        'e1',
        { status: GateEntryStatus.APPROVED },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});