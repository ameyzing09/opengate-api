import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type { HelpdeskTicketDomain, HelpdeskTicketDto } from '../helpdesk.types.js';

export class HelpdeskRoleMapper extends BaseRoleMapper<
  HelpdeskTicketDomain,
  HelpdeskTicketDto
> {
  mapList(role: Role, items: HelpdeskTicketDomain[]): HelpdeskTicketDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  protected forCommittee(domain: HelpdeskTicketDomain): HelpdeskTicketDto {
    return this.project(domain);
  }

  protected forGuard(): HelpdeskTicketDto {
    throw new ForbiddenException('Guards cannot access helpdesk tickets');
  }

  protected forResident(domain: HelpdeskTicketDomain): HelpdeskTicketDto {
    return this.project(domain);
  }

  /** Allowlist: photo keys, phones, emails and KYC never leave this mapper. */
  private project(domain: HelpdeskTicketDomain): HelpdeskTicketDto {
    return {
      id: domain.id,
      ticketNumber: domain.ticketNumber,
      flatId: domain.flatId,
      wing: domain.wing,
      flatNumber: domain.flatNumber,
      category: domain.category,
      priority: domain.priority,
      status: domain.status,
      title: domain.title,
      description: domain.description,
      hasIssuePhoto: Boolean(domain.issuePhotoKey),
      hasResolutionPhoto: Boolean(domain.resolutionPhotoKey),
      assignedToName: domain.assignedToName,
      resolutionNote: domain.resolutionNote,
      resolvedAt: domain.resolvedAt?.toISOString() ?? null,
      rating: domain.rating,
      ratingComment: domain.ratingComment,
      ratedAt: domain.ratedAt?.toISOString() ?? null,
      createdAt: domain.createdAt.toISOString(),
      updatedAt: domain.updatedAt.toISOString(),
    };
  }
}
