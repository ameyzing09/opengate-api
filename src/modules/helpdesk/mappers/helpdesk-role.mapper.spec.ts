import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  HelpdeskCategory,
  HelpdeskPriority,
  HelpdeskStatus,
} from '../../../common/enums/helpdesk.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import { HelpdeskRoleMapper } from './helpdesk-role.mapper.js';
import type { HelpdeskTicketDomain } from '../helpdesk.types.js';

const domain: HelpdeskTicketDomain = {
  id: 't1',
  ticketNumber: 'HD-2026-0001',
  flatId: 'f1',
  wing: 'B',
  flatNumber: '304',
  raisedByUserId: 'u1',
  category: HelpdeskCategory.ELECTRICAL,
  priority: HelpdeskPriority.HIGH,
  status: HelpdeskStatus.OPEN,
  title: 'No power',
  description: 'MCB trip',
  issuePhotoKey: 'helpdesk-photos/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg',
  assignedToName: null,
  assignedByUserId: 'u2',
  resolutionNote: null,
  resolutionPhotoKey: null,
  resolvedAt: null,
  rating: null,
  ratingComment: null,
  ratedAt: null,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-01T00:00:00Z'),
};

describe('HelpdeskRoleMapper privacy wall', () => {
  it('projects booleans instead of photo keys for committee and residents', () => {
    const mapper = new HelpdeskRoleMapper();
    for (const role of [Role.CHAIRMAN, Role.SECRETARY, Role.RESIDENT]) {
      const dto = mapper.mapForRole(role, domain);
      expect(dto.hasIssuePhoto).toBe(true);
      expect(dto).not.toHaveProperty('issuePhotoKey');
      expect(dto).not.toHaveProperty('raisedByUserId');
      expect(dto).not.toHaveProperty('assignedByUserId');
    }
  });

  it('fails closed for GUARD', () => {
    expect(() =>
      new HelpdeskRoleMapper().mapForRole(Role.GUARD, domain),
    ).toThrow(ForbiddenException);
  });
});
