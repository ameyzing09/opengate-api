import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { GateEntryStatus } from '../../common/enums/gate-entry-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { GateService } from './gate.service.js';
import type { GateRepository } from './gate.repository.js';
import type { GateDecisionService } from './gate-decision.service.js';

describe('GateService', () => {
  const gateDecisionService = {} as unknown as GateDecisionService;

  it('denies pending list for chairman role', async () => {
    const gateRepository = {} as unknown as GateRepository;
    const service = new GateService(gateRepository, gateDecisionService);
    await expect(
      service.listPending({
        id: 'u1',
        role: Role.CHAIRMAN,
        flatId: null,
        displayName: 'C',
        preferredLocale: 'en',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('delegates decide to GateDecisionService', async () => {
    const decide = vi.fn().mockRejectedValue(new ForbiddenException());
    const gateRepository = {} as unknown as GateRepository;
    const decisionService = { decide } as unknown as GateDecisionService;
    const service = new GateService(gateRepository, decisionService);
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
    expect(decide).toHaveBeenCalled();
  });
});
