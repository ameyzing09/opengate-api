import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { OccupancyStatus } from '../../../common/enums/occupancy-status.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import { FlatDirectoryRoleMapper } from './flat-directory-role.mapper.js';
import type { FlatDirectoryDetailDomain } from '../directory.types.js';

const domain: FlatDirectoryDetailDomain = {
  id: 'f1',
  wing: 'B',
  flatNumber: '304',
  occupancyStatus: OccupancyStatus.OCCUPIED,
  members: [],
  pets: [],
  emergencyContacts: [],
};

describe('FlatDirectoryRoleMapper', () => {
  it('projects detail for residents and committee', () => {
    const mapper = new FlatDirectoryRoleMapper();
    expect(mapper.mapForRole(Role.RESIDENT, domain).flatNumber).toBe('304');
    expect(mapper.mapForRole(Role.SECRETARY, domain).wing).toBe('B');
  });

  it('fails closed for GUARD and TREASURER', () => {
    const mapper = new FlatDirectoryRoleMapper();
    expect(() => mapper.mapForRole(Role.GUARD, domain)).toThrow(
      ForbiddenException,
    );
    expect(() => mapper.mapForRole(Role.TREASURER, domain)).toThrow(
      ForbiddenException,
    );
  });
});
