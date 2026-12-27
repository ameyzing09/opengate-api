import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { KycVerificationStatus } from '../../common/enums/kyc.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import {
  assertKycCommittee,
  assertKycRole,
  assertOwnsFlat,
  resolveKycFlatId,
  scopedListFlatId,
} from './kyc-access.js';
import { auditKycView } from './kyc-audit.js';
import { KycDocumentRepository } from './kyc-document.repository.js';
import { KycLeaseRepository } from './kyc-lease.repository.js';
import { KycStorageService } from './kyc-storage.service.js';
import type { KycMultipart } from './read-kyc-upload.util.js';
import {
  ListDocumentsQueryDto,
  ReviewKycDocumentDto,
  UploadKycDocumentFieldsDto,
} from './dto/kyc.dto.js';
import { KycRoleMapper } from './mappers/kyc-role.mapper.js';
import type { KycDocumentDto, StreamedKycFile } from './kyc.types.js';

@Injectable()
export class KycDocumentService {
  private readonly mapper = new KycRoleMapper();

  constructor(
    private readonly documents: KycDocumentRepository,
    private readonly leases: KycLeaseRepository,
    private readonly storage: KycStorageService,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async upload(
    user: AuthenticatedUser,
    payload: KycMultipart,
  ): Promise<KycDocumentDto> {
    assertKycRole(user);
    const fields = await this.parseFields(payload.fields);
    const flatId = resolveKycFlatId(user, fields.flatId);
    await this.requireFlat(flatId);
    await this.assertLeaseFlat(fields.tenantLeaseId, flatId);
    const record = await this.persistUpload(user, flatId, fields, payload);
    await this.audit.record({
      actorId: user.id,
      action: 'KYC_DOCUMENT_UPLOADED',
      resource: `kyc/documents/${record.id}`,
      metadata: { documentId: record.id, flatId, docType: record.docType },
    });
    return this.mapper.mapDocument(user.role, record);
  }

  async list(
    user: AuthenticatedUser,
    query: ListDocumentsQueryDto,
  ): Promise<KycDocumentDto[]> {
    const flatId = scopedListFlatId(user, query.flatId);
    const rows = await this.documents.list({
      flatId,
      status: query.status,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'KYC_DOCUMENT_VIEWED',
      resource: 'kyc/documents',
      metadata: {
        actorUserId: user.id,
        actorRole: user.role,
        flatId: flatId ?? null,
        accessMode: 'METADATA',
        count: rows.length,
      },
    });
    for (const row of rows) {
      await auditKycView(this.audit, user, row, 'METADATA');
    }
    return this.mapper.mapDocumentList(user.role, rows);
  }

  async stream(
    user: AuthenticatedUser,
    id: string,
  ): Promise<StreamedKycFile> {
    assertKycRole(user);
    const doc = await this.documents.findById(id);
    if (!doc) {
      throw new NotFoundException('KYC document not found');
    }
    assertOwnsFlat(user, doc.flatId);
    await auditKycView(this.audit, user, doc, 'STREAM');
    const object = await this.storage.fetch(doc.storageKey, doc.flatId);
    return {
      body: object.body,
      contentType: doc.mimeType,
      fileName: doc.fileName,
    };
  }

  async review(
    user: AuthenticatedUser,
    id: string,
    dto: ReviewKycDocumentDto,
  ): Promise<KycDocumentDto> {
    assertKycCommittee(user);
    const existing = await this.documents.findById(id);
    if (!existing) {
      throw new NotFoundException('KYC document not found');
    }
    if (
      dto.verificationStatus === KycVerificationStatus.REJECTED &&
      !dto.reviewNote
    ) {
      throw new BadRequestException({
        code: 'REVIEW_NOTE_REQUIRED',
        message: 'reviewNote is required to reject a document',
      });
    }
    const saved = await this.documents.review(id, {
      verificationStatus: dto.verificationStatus,
      reviewNote: dto.reviewNote ?? null,
      reviewedByUserId: user.id,
      reviewedAt: new Date(),
    });
    await this.audit.record({
      actorId: user.id,
      action: 'KYC_DOCUMENT_REVIEWED',
      resource: `kyc/documents/${id}`,
      metadata: { documentId: id, status: dto.verificationStatus },
    });
    return this.mapper.mapDocument(user.role, saved);
  }

  private async persistUpload(
    user: AuthenticatedUser,
    flatId: string,
    fields: UploadKycDocumentFieldsDto,
    payload: KycMultipart,
  ) {
    const stored = await this.storage.upload(
      flatId,
      payload.file,
      payload.fileName,
    );
    return this.documents.create({
      flatId,
      tenantLeaseId: fields.tenantLeaseId ?? null,
      docType: fields.docType,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      storageKey: stored.storageKey,
      uploadedByUserId: user.id,
    });
  }

  private async parseFields(
    fields: Record<string, string>,
  ): Promise<UploadKycDocumentFieldsDto> {
    const dto = plainToInstance(UploadKycDocumentFieldsDto, fields);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length > 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Invalid KYC upload fields',
      });
    }
    return dto;
  }

  private async requireFlat(flatId: string): Promise<void> {
    if (!(await this.documents.flatExists(flatId))) {
      throw new NotFoundException('Flat not found');
    }
  }

  private async assertLeaseFlat(
    tenantLeaseId: string | undefined,
    flatId: string,
  ): Promise<void> {
    if (!tenantLeaseId) {
      return;
    }
    const lease = await this.leases.findById(tenantLeaseId);
    if (!lease || lease.flatId !== flatId) {
      throw new BadRequestException({
        code: 'INVALID_LEASE',
        message: 'tenantLeaseId must belong to the same flat',
      });
    }
  }
}
