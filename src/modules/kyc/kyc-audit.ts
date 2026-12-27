import type { IAuditLogger } from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import type { KycDocumentDomain } from './kyc.types.js';

export async function auditKycView(
  audit: IAuditLogger,
  user: AuthenticatedUser,
  doc: Pick<KycDocumentDomain, 'id' | 'flatId' | 'docType'>,
  accessMode: 'METADATA' | 'STREAM',
): Promise<void> {
  await audit.record({
    actorId: user.id,
    action: 'KYC_DOCUMENT_VIEWED',
    resource: `kyc/documents/${doc.id}`,
    metadata: {
      actorUserId: user.id,
      actorRole: user.role,
      flatId: doc.flatId,
      documentId: doc.id,
      docType: doc.docType,
      accessMode,
    },
  });
}
