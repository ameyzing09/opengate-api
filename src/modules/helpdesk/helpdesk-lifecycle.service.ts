import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { HelpdeskStatus } from '../../common/enums/helpdesk.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import {
  AssignHelpdeskTicketDto,
  RateHelpdeskTicketDto,
  ReopenHelpdeskTicketDto,
  UpdateHelpdeskStatusDto,
} from './dto/helpdesk.dto.js';
import {
  loadOwnedTicket,
  loadTicket,
  persistTicket,
  toTicketEntity,
} from './helpdesk-access.js';
import { HelpdeskPhotoService } from './helpdesk-photo.service.js';
import { HelpdeskRepository } from './helpdesk.repository.js';
import { HelpdeskRoleMapper } from './mappers/helpdesk-role.mapper.js';
import type { HelpdeskTicketDto, TicketPatch } from './helpdesk.types.js';

@Injectable()
export class HelpdeskLifecycleService {
  private readonly mapper = new HelpdeskRoleMapper();

  constructor(
    private readonly repository: HelpdeskRepository,
    private readonly photos: HelpdeskPhotoService,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async assign(
    user: AuthenticatedUser,
    id: string,
    dto: AssignHelpdeskTicketDto,
  ): Promise<HelpdeskTicketDto> {
    const ticket = await loadTicket(this.repository, id);
    const entity = toTicketEntity(ticket);
    if (ticket.status !== HelpdeskStatus.IN_PROGRESS) {
      entity.startProgress();
    }
    return this.save(user, ticket, 'HELPDESK_ASSIGNED', {
      status: entity.status,
      assignedToName: dto.assignedToName,
      assignedByUserId: user.id,
    });
  }

  async updateStatus(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateHelpdeskStatusDto,
  ): Promise<HelpdeskTicketDto> {
    if (
      dto.status !== HelpdeskStatus.ESCALATED &&
      dto.status !== HelpdeskStatus.RESOLVED
    ) {
      throw new BadRequestException('Status must be ESCALATED or RESOLVED');
    }
    const ticket = await loadTicket(this.repository, id);
    const patch = await this.statusPatch(toTicketEntity(ticket), dto);
    return this.save(user, ticket, 'HELPDESK_STATUS_UPDATED', patch);
  }

  async cancel(user: AuthenticatedUser, id: string): Promise<HelpdeskTicketDto> {
    const ticket = await loadOwnedTicket(this.repository, user, id);
    toTicketEntity(ticket).cancel();
    return this.save(user, ticket, 'HELPDESK_CANCELLED', {
      status: HelpdeskStatus.CANCELLED,
    });
  }

  async rate(
    user: AuthenticatedUser,
    id: string,
    dto: RateHelpdeskTicketDto,
  ): Promise<HelpdeskTicketDto> {
    const ticket = await loadOwnedTicket(this.repository, user, id);
    if (ticket.rating !== null || ticket.status === HelpdeskStatus.CLOSED) {
      throw new ConflictException({
        code: 'ALREADY_RATED',
        message: 'Ticket has already been rated',
      });
    }
    toTicketEntity(ticket).closeWithRating(dto.rating);
    return this.save(user, ticket, 'HELPDESK_RATED', {
      status: HelpdeskStatus.CLOSED,
      rating: dto.rating,
      ratingComment: dto.ratingComment ?? null,
      ratedAt: new Date(),
    });
  }

  async reopen(
    user: AuthenticatedUser,
    id: string,
    dto: ReopenHelpdeskTicketDto,
  ): Promise<HelpdeskTicketDto> {
    const ticket = await loadOwnedTicket(this.repository, user, id);
    toTicketEntity(ticket).reopen();
    return this.save(user, ticket, 'HELPDESK_REOPENED', {
      status: HelpdeskStatus.OPEN,
      resolvedAt: null,
      resolutionNote: dto.reason,
    });
  }

  private async statusPatch(
    entity: ReturnType<typeof toTicketEntity>,
    dto: UpdateHelpdeskStatusDto,
  ): Promise<TicketPatch> {
    if (dto.status === HelpdeskStatus.ESCALATED) {
      entity.escalate();
      return { status: entity.status };
    }
    if (!dto.resolutionNote) {
      throw new BadRequestException({
        code: 'RESOLUTION_NOTE_REQUIRED',
        message: 'resolutionNote is required to resolve a ticket',
      });
    }
    entity.resolve();
    return {
      status: entity.status,
      resolutionNote: dto.resolutionNote,
      resolutionPhotoKey: await this.photos.assertStoredKey(dto.resolutionPhotoKey),
      resolvedAt: new Date(),
    };
  }

  private async save(
    user: AuthenticatedUser,
    ticket: Awaited<ReturnType<typeof loadTicket>>,
    action: string,
    patch: TicketPatch,
  ): Promise<HelpdeskTicketDto> {
    const saved = await persistTicket(this.repository, ticket, patch);
    await this.audit.record({
      actorId: user.id,
      action,
      resource: `helpdesk/tickets/${saved.id}`,
      metadata: { ticketId: saved.id },
    });
    return this.mapper.mapForRole(user.role, saved);
  }
}
