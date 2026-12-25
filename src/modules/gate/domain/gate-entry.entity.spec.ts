import { describe, expect, it } from 'vitest';
import { GateEntryStatus } from '../../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../../common/enums/gate-entry-type.enum.js';
import { DomainTransitionException } from './domain-transition.exception.js';
import { GateEntryEntity } from './gate-entry.entity.js';

function pending(type: GateEntryType): GateEntryEntity {
  return GateEntryEntity.fromProps({
    id: 'e1',
    status: GateEntryStatus.PENDING,
    entryType: type,
  });
}

function terminal(
  status: GateEntryStatus,
  type = GateEntryType.VISITOR,
): GateEntryEntity {
  return GateEntryEntity.fromProps({
    id: 'e-term',
    status,
    entryType: type,
  });
}

describe('GateEntryEntity', () => {
  it.each([
    [GateEntryType.VISITOR, 'approve', GateEntryStatus.APPROVED],
    [GateEntryType.DELIVERY, 'approve', GateEntryStatus.APPROVED],
    [GateEntryType.VISITOR, 'deny', GateEntryStatus.DENIED],
    [GateEntryType.DAILY_HELP, 'deny', GateEntryStatus.DENIED],
    [GateEntryType.CHILD_EXIT, 'expire', GateEntryStatus.EXPIRED],
    [GateEntryType.DELIVERY, 'expire', GateEntryStatus.EXPIRED],
  ] as const)(
    'PENDING %s -> %s via %s',
    (entryType, method, expected) => {
      const entity = pending(entryType);
      const result = entity[method]();
      expect(result).toBe(expected);
      expect(entity.status).toBe(expected);
    },
  );

  it('allows PENDING DELIVERY -> LEAVE_AT_GATE', () => {
    const entity = pending(GateEntryType.DELIVERY);
    expect(entity.leaveAtGate()).toBe(GateEntryStatus.LEAVE_AT_GATE);
  });

  it.each([
    GateEntryType.VISITOR,
    GateEntryType.DAILY_HELP,
    GateEntryType.CHILD_EXIT,
  ])('rejects LEAVE_AT_GATE for %s', (entryType) => {
    const entity = pending(entryType);
    expect(() => entity.leaveAtGate()).toThrow(DomainTransitionException);
    expect(entity.status).toBe(GateEntryStatus.PENDING);
  });

  const terminalStatuses = [
    GateEntryStatus.APPROVED,
    GateEntryStatus.DENIED,
    GateEntryStatus.LEAVE_AT_GATE,
    GateEntryStatus.EXPIRED,
  ] as const;

  const transitionMethods = ['approve', 'deny', 'expire', 'leaveAtGate'] as const;

  it.each(
    terminalStatuses.flatMap((status) =>
      transitionMethods.map((method) => [status, method] as const),
    ),
  )('rejects %s from %s', (status, method) => {
    const type =
      status === GateEntryStatus.LEAVE_AT_GATE
        ? GateEntryType.DELIVERY
        : GateEntryType.VISITOR;
    const entity = terminal(status, type);
    expect(() => entity[method]()).toThrow(DomainTransitionException);
    expect(entity.status).toBe(status);
  });
});