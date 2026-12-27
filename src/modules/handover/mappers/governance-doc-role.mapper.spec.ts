import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  GovernanceDocCategory,
  GovernanceDocVisibility,
} from '../../../common/enums/governance.enum.js';
import { Role } from '../../../common/enums/role.enum.js';
import { GovernanceDocRoleMapper } from './governance-doc-role.mapper.js';
import type { GovernanceDocDomain } from '../handover.types.js';

const doc: GovernanceDocDomain = {
  id: 'd1',
  title: 'Bylaws',
  category: GovernanceDocCategory.BYLAWS,
  visibility: GovernanceDocVisibility.PUBLIC,
  fileName: 'bylaws.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 12,
  storageKey: 'governance-docs/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf',
  notes: null,
  documentDate: null,
  uploadedByUserId: 'u1',
  isArchived: false,
  createdAt: new Date('2026-12-01T00:00:00Z'),
};

describe('GovernanceDocRoleMapper', () => {
  it('never emits storageKey', () => {
    const dto = new GovernanceDocRoleMapper().mapForRole(Role.RESIDENT, doc);
    expect(dto).not.toHaveProperty('storageKey');
    expect(JSON.stringify(dto)).not.toContain('governance-docs');
  });

  it('fails closed for GUARD', () => {
    expect(() =>
      new GovernanceDocRoleMapper().mapForRole(Role.GUARD, doc),
    ).toThrow(ForbiddenException);
  });

  it('blocks residents from COMMITTEE_ONLY documents', () => {
    const secret = {
      ...doc,
      visibility: GovernanceDocVisibility.COMMITTEE_ONLY,
    };
    expect(() =>
      new GovernanceDocRoleMapper().mapForRole(Role.RESIDENT, secret),
    ).toThrow(ForbiddenException);
  });
});
