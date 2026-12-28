import type { CommitteeHandover, GovernanceDocument } from '@prisma/client';
import {
  CommitteeOfficeRole,
  GovernanceDocCategory,
  GovernanceDocVisibility,
} from '../../common/enums/governance.enum.js';
import type {
  CommitteeHandoverDomain,
  GovernanceDocDomain,
} from './handover.types.js';

export function toGovernanceDoc(row: GovernanceDocument): GovernanceDocDomain {
  return {
    id: row.id,
    title: row.title,
    category: row.category as GovernanceDocCategory,
    visibility: row.visibility as GovernanceDocVisibility,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    storageKey: row.storageKey,
    notes: row.notes,
    documentDate: row.documentDate,
    uploadedByUserId: row.uploadedByUserId,
    isArchived: row.isArchived,
    createdAt: row.createdAt,
  };
}

export function toHandover(row: CommitteeHandover): CommitteeHandoverDomain {
  return {
    id: row.id,
    roleTransferred: row.roleTransferred as CommitteeOfficeRole,
    fromUserId: row.fromUserId,
    toUserId: row.toUserId,
    initiatedByUserId: row.initiatedByUserId,
    handoverNote: row.handoverNote,
    effectiveAt: row.effectiveAt,
  };
}
