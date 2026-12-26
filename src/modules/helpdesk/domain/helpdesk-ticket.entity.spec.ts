import { describe, expect, it } from 'vitest';
import { DomainTransitionException } from '../../../common/domain/domain-transition.exception.js';
import { HelpdeskStatus } from '../../../common/enums/helpdesk.enum.js';
import { HelpdeskTicketEntity } from './helpdesk-ticket.entity.js';

function ticket(
  status: HelpdeskStatus,
  rating: number | null = null,
): HelpdeskTicketEntity {
  return HelpdeskTicketEntity.fromProps({
    id: 't1',
    status,
    flatId: 'flat-1',
    rating,
  });
}

describe('HelpdeskTicketEntity', () => {
  it.each([
    [HelpdeskStatus.OPEN, 'startProgress', HelpdeskStatus.IN_PROGRESS],
    [HelpdeskStatus.OPEN, 'escalate', HelpdeskStatus.ESCALATED],
    [HelpdeskStatus.OPEN, 'cancel', HelpdeskStatus.CANCELLED],
    [HelpdeskStatus.IN_PROGRESS, 'resolve', HelpdeskStatus.RESOLVED],
    [HelpdeskStatus.IN_PROGRESS, 'escalate', HelpdeskStatus.ESCALATED],
    [HelpdeskStatus.ESCALATED, 'startProgress', HelpdeskStatus.IN_PROGRESS],
    [HelpdeskStatus.ESCALATED, 'resolve', HelpdeskStatus.RESOLVED],
    [HelpdeskStatus.RESOLVED, 'reopen', HelpdeskStatus.OPEN],
  ] as const)('%s via %s -> %s', (from, method, expected) => {
    const entity = ticket(from);
    expect(entity[method]()).toBe(expected);
    expect(entity.status).toBe(expected);
  });

  it('RESOLVED + rating 1..5 -> CLOSED', () => {
    const entity = ticket(HelpdeskStatus.RESOLVED);
    expect(entity.closeWithRating(5)).toBe(HelpdeskStatus.CLOSED);
  });

  it('rejects a second rating', () => {
    const entity = ticket(HelpdeskStatus.CLOSED, 4);
    expect(() => entity.closeWithRating(5)).toThrow(DomainTransitionException);
  });

  it.each([
    [HelpdeskStatus.CLOSED, 'cancel'],
    [HelpdeskStatus.CANCELLED, 'startProgress'],
    [HelpdeskStatus.OPEN, 'resolve'],
    [HelpdeskStatus.IN_PROGRESS, 'cancel'],
    [HelpdeskStatus.RESOLVED, 'escalate'],
  ] as const)('illegal %s via %s', (from, method) => {
    expect(() => ticket(from)[method]()).toThrow(DomainTransitionException);
  });
});
