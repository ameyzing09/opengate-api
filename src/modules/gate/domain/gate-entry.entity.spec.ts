import { describe, expect, it } from 'vitest';
import { GateEntryStatus } from '../../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../../common/enums/gate-entry-type.enum.js';
import { DomainTransitionException } from './domain-transition.exception.js';
import { GateEntryEntity } from './gate-entry.entity.js';

describe('GateEntryEntity', () => {
  it('allows PENDING to APPROVED', () => {
    const entity = GateEntryEntity.fromProps({
      id: 'e1',
      status: GateEntryStatus.PENDING,
      entryType: GateEntryType.VISITOR,
    });
    expect(entity.approve()).toBe(GateEntryStatus.APPROVED);
  });

  it('allows LEAVE_AT_GATE only for DELIVERY', () => {
    const delivery = GateEntryEntity.fromProps({
      id: 'e2',
      status: GateEntryStatus.PENDING,
      entryType: GateEntryType.DELIVERY,
    });
    expect(delivery.leaveAtGate()).toBe(GateEntryStatus.LEAVE_AT_GATE);

    const visitor = GateEntryEntity.fromProps({
      id: 'e3',
      status: GateEntryStatus.PENDING,
      entryType: GateEntryType.VISITOR,
    });
    expect(() => visitor.leaveAtGate()).toThrow(DomainTransitionException);
  });

  it('rejects transitions from terminal states', () => {
    const denied = GateEntryEntity.fromProps({
      id: 'e4',
      status: GateEntryStatus.DENIED,
      entryType: GateEntryType.VISITOR,
    });
    expect(() => denied.approve()).toThrow(DomainTransitionException);
  });
});
