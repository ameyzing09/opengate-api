import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { GateEntryStatus } from '../../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../../common/enums/gate-entry-type.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import type { GateEntryDomain } from '../gate.types.js';
import { GateEntryRoleMapper } from './gate-entry-role.mapper.js';

const GUARD_ALLOWLIST = [
  'id',
  'clientIdempotencyKey',
  'flatId',
  'wing',
  'flatNumber',
  'entryType',
  'status',
  'visitorName',
  'deliveryPartner',
  'vehicleNumber',
  'isHighPriority',
  'hasPhoto',
  'isOfflineCaptured',
  'clientCapturedAt',
  'decidedAt',
  'createdAt',
];

function domain(extra: Record<string, unknown> = {}): GateEntryDomain {
  return {
    id: 'e1',
    clientIdempotencyKey: 'k1',
    flatId: 'f1',
    wing: 'A',
    flatNumber: '101',
    loggedByGuardId: 'g1',
    decidedByResidentId: 'r1',
    entryType: GateEntryType.VISITOR,
    status: GateEntryStatus.APPROVED,
    visitorName: 'Visitor',
    deliveryPartner: null,
    vehicleNumber: 'MH12AB1234',
    note: 'internal note',
    photoObjectKey: 'kyc/secret.jpg',
    isOfflineCaptured: true,
    clientCapturedAt: new Date('2026-01-01T00:00:00.000Z'),
    decidedAt: new Date('2026-01-01T00:05:00.000Z'),
    createdAt: new Date('2026-01-01T00:00:01.000Z'),
    ...extra,
  };
}

describe('GateEntryRoleMapper guard allowlist', () => {
  const mapper = new GateEntryRoleMapper();

  it('only emits allow-listed keys, even if the domain grows new columns', () => {
    const grown = domain({ futureSecretColumn: 'leak', residentPhone: '+91' });
    const dto = mapper.mapForRole(Role.GUARD, grown);
    expect(Object.keys(dto).every((key) => GUARD_ALLOWLIST.includes(key))).toBe(
      true,
    );
    expect(JSON.stringify(dto)).not.toContain('leak');
  });

  it('never exposes note, photo key or resident decision identity to guards', () => {
    const dto = mapper.mapForRole(Role.GUARD, domain()) as Record<
      string,
      unknown
    >;
    expect(dto.note).toBeUndefined();
    expect(dto.photoObjectKey).toBeUndefined();
    expect(dto.decidedByResidentId).toBeUndefined();
    expect(dto.loggedByGuardId).toBeUndefined();
    expect(dto.wing).toBe('A');
    expect(dto.visitorName).toBe('Visitor');
  });

  it('exposes only a hasPhoto boolean, never the storage key', () => {
    for (const role of [Role.GUARD, Role.RESIDENT, Role.CHAIRMAN]) {
      const dto = mapper.mapForRole(role, domain());
      expect(dto.hasPhoto).toBe(true);
      expect(JSON.stringify(dto)).not.toContain('kyc/secret.jpg');
    }
    expect(
      mapper.mapForRole(Role.GUARD, domain({ photoObjectKey: null })).hasPhoto,
    ).toBe(false);
  });

  it('fails closed for an unknown role', () => {
    expect(() =>
      mapper.mapForRole('INTRUDER' as Role, domain()),
    ).toThrow(ForbiddenException);
  });

  it('keeps note visible to committee roles', () => {
    expect(mapper.mapForRole(Role.CHAIRMAN, domain()).note).toBe(
      'internal note',
    );
  });
});
