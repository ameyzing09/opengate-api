import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { RedactedPhone } from '../domain/redacted-phone.vo.js';
import { Role } from '../enums/role.enum.js';
import { ResidentProfileMapper } from './mappers/resident-profile.mapper.js';

describe('RedactedPhone', () => {
  it('does not serialize raw digits unless explicitly authorized', () => {
    const phone = RedactedPhone.from('+91 98765 43210');
    expect(phone.toJSON(false)).not.toBe(phone.reveal(true));
    expect(phone.toJSON(false)).toMatch(/\*/);
  });
});

describe('ResidentProfileMapper / BaseRoleMapper', () => {
  const mapper = new ResidentProfileMapper();
  const domain = {
    id: 'user-1',
    email: 'resident@example.com',
    phone: RedactedPhone.from('9876543210'),
  };

  it('strips phone and email for GUARD role', () => {
    const dto = mapper.mapForRole(Role.GUARD, domain);
    expect(dto).toEqual({ id: 'user-1' });
    expect(dto.phone).toBeUndefined();
    expect(dto.email).toBeUndefined();
  });

  it('exposes full phone for committee roles', () => {
    const dto = mapper.mapForRole(Role.CHAIRMAN, domain);
    expect(dto.phone).toBe('9876543210');
    expect(dto.email).toBe('resident@example.com');
  });

  it('throws ForbiddenException for an unmapped role', () => {
    expect(() =>
      mapper.mapForRole('UNKNOWN' as Role, domain),
    ).toThrow(ForbiddenException);
  });
});