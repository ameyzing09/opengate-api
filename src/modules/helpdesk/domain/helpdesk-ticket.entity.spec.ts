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

type EntityMethod =
  | 'startProgress'
  | 'escalate'
  | 'cancel'
  | 'resolve'
  | 'reopen';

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
  ] as const)('valid %s via %s -> %s', (from, method, expected) => {
    const entity = ticket(from);
    expect(invoke(entity, method)).toBe(expected);
    expect(entity.status).toBe(expected);
  });

  it('RESOLVED + rating 1..5 closes the ticket', () => {
    const entity = ticket(HelpdeskStatus.RESOLVED);
    expect(entity.closeWithRating(3)).toBe(HelpdeskStatus.CLOSED);
    expect(entity.status).toBe(HelpdeskStatus.CLOSED);
  });

  it.each([
    [HelpdeskStatus.OPEN, 3],
    [HelpdeskStatus.IN_PROGRESS, 5],
    [HelpdeskStatus.CLOSED, 4],
  ] as const)('rejects rating from %s', (status, rating) => {
    const entity = ticket(status, status === HelpdeskStatus.CLOSED ? 2 : null);
    expect(() => entity.closeWithRating(rating)).toThrow(DomainTransitionException);
  });

  it('rejects a second rating on an already-rated CLOSED ticket', () => {
    const entity = ticket(HelpdeskStatus.CLOSED, 4);
    expect(() => entity.closeWithRating(5)).toThrow(DomainTransitionException);
  });

  it.each([
    [HelpdeskStatus.CLOSED, 'cancel'],
    [HelpdeskStatus.CANCELLED, 'startProgress'],
    [HelpdeskStatus.OPEN, 'resolve'],
    [HelpdeskStatus.IN_PROGRESS, 'cancel'],
    [HelpdeskStatus.RESOLVED, 'escalate'],
    [HelpdeskStatus.CLOSED, 'resolve'],
  ] as const)('illegal transition from %s via %s', (from, method) => {
    expect(() => invoke(ticket(from), method)).toThrow(DomainTransitionException);
  });
});

function invoke(entity: HelpdeskTicketEntity, method: EntityMethod): HelpdeskStatus {
  switch (method) {
    case 'startProgress':
      return entity.startProgress();
    case 'escalate':
      return entity.escalate();
    case 'cancel':
      return entity.cancel();
    case 'resolve':
      return entity.resolve();
    case 'reopen':
      return entity.reopen();
  }
}