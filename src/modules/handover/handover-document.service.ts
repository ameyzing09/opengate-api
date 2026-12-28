import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GovernanceDocVisibility } from '../../common/enums/governance.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { parseIsoDate } from '../../common/time/ist-date.js';
import {
  ListGovernanceDocsQueryDto,
  UploadGovernanceDocFieldsDto,
} from './dto/handover.dto.js';
import {
  assertHandoverReader,
  assertMcRole,
  assertUploadCategory,
  isMcRole,
  residentMayRead,
} from './handover-access.js';
import { HandoverDocumentRepository } from './handover-document.repository.js';
import { HandoverStorageService } from './handover-storage.service.js';
import { GovernanceDocRoleMapper } from './mappers/governance-doc-role.mapper.js';
import type { HandoverMultipart } from './read-handover-upload.util.js';
import type {
  GovernanceDocDomain,
  GovernanceDocDto,
  StreamedGovernanceFile,
} from './handover.types.js';

@Injectable()
export class HandoverDocumentService {
  private readonly mapper = new GovernanceDocRoleMapper();

  constructor(
    private readonly documents: HandoverDocumentRepository,
    private readonly storage: HandoverStorageService,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async list(
    user: AuthenticatedUser,
    query: ListGovernanceDocsQueryDto,
  ): Promise<GovernanceDocDto[]> {
    assertHandoverReader(user);
    const rows = await this.documents.list({
      category: query.category,
      visibility: isMcRole(user.role) ? query.visibility : undefined,
      publicOnly: user.role === Role.RESIDENT,
    });
    return this.mapper.mapList(user.role, rows);
  }

  async upload(
    user: AuthenticatedUser,
    payload: HandoverMultipart,
  ): Promise<GovernanceDocDto> {
    assertMcRole(user);
    const fields = await this.parseFields(payload.fields);
    assertUploadCategory(user, fields.category);
    const stored = await this.storage.upload(payload.file, payload.fileName);
    const record = await this.documents.create({
      title: fields.title,
      category: fields.category,
      visibility: fields.visibility,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      storageKey: stored.storageKey,
      notes: fields.notes ?? null,
      documentDate: fields.documentDate
        ? parseIsoDate(fields.documentDate)
        : null,
      uploadedByUserId: user.id,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'GOVERNANCE_DOC_UPLOADED',
      resource: `handover/documents/${record.id}`,
      metadata: { documentId: record.id, category: record.category },
    });
    return this.mapper.mapForRole(user.role, record);
  }

  async stream(
    user: AuthenticatedUser,
    id: string,
  ): Promise<StreamedGovernanceFile> {
    assertHandoverReader(user);
    const doc = await this.requireReadable(user, id);
    if (doc.visibility === GovernanceDocVisibility.COMMITTEE_ONLY) {
      await this.audit.record({
        actorId: user.id,
        action: 'GOVERNANCE_DOC_VIEWED',
        resource: `handover/documents/${doc.id}`,
        metadata: { documentId: doc.id, visibility: doc.visibility },
      });
    }
    const object = await this.storage.fetch(doc.storageKey);
    return {
      body: object.body,
      contentType: doc.mimeType,
      fileName: doc.fileName,
    };
  }

  async archive(
    user: AuthenticatedUser,
    id: string,
  ): Promise<GovernanceDocDto> {
    if (user.role !== Role.CHAIRMAN && user.role !== Role.SECRETARY) {
      throw new ForbiddenException('Insufficient role for this resource');
    }
    const existing = await this.documents.findById(id);
    if (!existing) {
      throw new NotFoundException('Governance document not found');
    }
    const saved = await this.documents.archive(id);
    await this.audit.record({
      actorId: user.id,
      action: 'GOVERNANCE_DOC_ARCHIVED',
      resource: `handover/documents/${id}`,
      metadata: { documentId: id },
    });
    return this.mapper.mapForRole(user.role, saved);
  }

  private async requireReadable(
    user: AuthenticatedUser,
    id: string,
  ): Promise<GovernanceDocDomain> {
    const doc = await this.documents.findById(id);
    if (!doc) {
      throw new NotFoundException('Governance document not found');
    }
    if (user.role === Role.RESIDENT && !residentMayRead(doc)) {
      throw new ForbiddenException('Insufficient role for this resource');
    }
    return doc;
  }

  private async parseFields(
    fields: Record<string, string>,
  ): Promise<UploadGovernanceDocFieldsDto> {
    const dto = plainToInstance(UploadGovernanceDocFieldsDto, fields);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length > 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Invalid governance document fields',
      });
    }
    return dto;
  }
}
