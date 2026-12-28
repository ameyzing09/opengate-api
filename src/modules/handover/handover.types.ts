import type {
  CommitteeOfficeRole,
  GovernanceDocCategory,
  GovernanceDocVisibility,
} from '../../common/enums/governance.enum.js';
import type { Role } from '../../common/enums/role.enum.js';

export type GovernanceDocDomain = {
  id: string;
  title: string;
  category: GovernanceDocCategory;
  visibility: GovernanceDocVisibility;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  notes: string | null;
  documentDate: Date | null;
  uploadedByUserId: string;
  isArchived: boolean;
  createdAt: Date;
};

export type GovernanceDocDto = {
  id: string;
  title: string;
  category: GovernanceDocCategory;
  visibility: GovernanceDocVisibility;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  notes: string | null;
  documentDate: string | null;
  isArchived: boolean;
  createdAt: string;
};

export type CommitteeHandoverDomain = {
  id: string;
  roleTransferred: CommitteeOfficeRole;
  fromUserId: string;
  toUserId: string;
  initiatedByUserId: string;
  handoverNote: string;
  effectiveAt: Date;
};

export type CommitteeHandoverDto = {
  id: string;
  roleTransferred: CommitteeOfficeRole;
  fromUserId: string;
  toUserId: string;
  initiatedByUserId: string;
  handoverNote: string;
  effectiveAt: string;
};

export type GovernanceDocListFilter = {
  category?: GovernanceDocCategory;
  visibility?: GovernanceDocVisibility;
  publicOnly: boolean;
};

export type CreateGovernanceDocInput = {
  title: string;
  category: GovernanceDocCategory;
  visibility: GovernanceDocVisibility;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  notes: string | null;
  documentDate: Date | null;
  uploadedByUserId: string;
};

export type StreamedGovernanceFile = {
  body: Buffer;
  contentType: string;
  fileName: string;
};

export type EligibleUserDomain = {
  id: string;
  displayName: string;
  role: Role;
  wing: string | null;
  flatNumber: string | null;
};

export type EligibleUserDto = {
  id: string;
  displayName: string;
  role: Exclude<Role, Role.GUARD>;
  flatLabel: string | null;
};

export type TransferOfficeInput = {
  roleTransferred: CommitteeOfficeRole;
  fromUserId: string;
  toUserId: string;
  initiatedByUserId: string;
  handoverNote: string;
};
