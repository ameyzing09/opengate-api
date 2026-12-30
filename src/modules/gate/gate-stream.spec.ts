import { describe, expect, it } from 'vitest';
import { GateEntryStatus } from '../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../common/enums/gate-entry-type.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import { GateStreamProjector } from './gate-stream.projector.js';
import type { GateEntryDomain } from './gate.types.js';

function domain(flatId: string): GateEntryDomain {
  return {
    id: 'e1',
    clientIdempotencyKey: 'k1',
    flatId,
    wing: 'A',
    flatNumber: '101',
    loggedByGuardId: 'g1',
    decidedByResidentId: null,
    entryType: GateEntryType.VISITOR,
    status: GateEntryStatus.PENDING,
    visitorName: 'Visitor',
    deliveryPartner: null,
    vehicleNumber: null,
    note: 'resident-only note',
    photoObjectKey: 'photos/secret.jpg',
    isOfflineCaptured: false,
    clientCapturedAt: new Date('2026-12-30T00:00:00.000Z'),
    decidedAt: null,
    createdAt: new Date('2026-12-30T00:00:01.000Z'),
  };
}

describe('Gate stream projection', () => {
  const projector = new GateStreamProjector();

  it('sends residents only events for their own flat', () => {
    const resident = {
      id: 'r1',
      role: Role.RESIDENT,
      flatId: 'flat-mine',
      displayName: 'R',
      preferredLocale: 'en',
    };
    const own = projector.project(resident, domain('flat-mine'));
    const other = projector.project(resident, domain('flat-other'));
    expect(own?.flatId).toBe('flat-mine');
    expect(own?.note).toBe('resident-only note');
    expect(other).toBeNull();
  });

  it('projects guard events without resident PII or note', () => {
    const guard = {
      id: 'g1',
      role: Role.GUARD,
      flatId: null,
      displayName: 'G',
      preferredLocale: 'en',
    };
    const dto = projector.project(guard, domain('flat-mine'));
    expect(dto).not.toBeNull();
    const json = JSON.stringify(dto);
    expect(dto?.note).toBeUndefined();
    expect(json).not.toContain('resident-only note');
    expect(json).not.toContain('photos/secret.jpg');
    expect(json).not.toMatch(/phone|email/i);
  });
});
