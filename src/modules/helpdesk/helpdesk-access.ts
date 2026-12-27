import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { HelpdeskTicketEntity } from './domain/helpdesk-ticket.entity.js';
import type { HelpdeskRepository } from './helpdesk.repository.js';
import type { HelpdeskTicketDomain, TicketPatch } from './helpdesk.types.js';

export function toTicketEntity(
  ticket: HelpdeskTicketDomain,
): HelpdeskTicketEntity {
  return HelpdeskTicketEntity.fromProps({
    id: ticket.id,
    status: ticket.status,
    flatId: ticket.flatId,
    rating: ticket.rating,
  });
}

export async function loadTicket(
  repository: HelpdeskRepository,
  id: string,
): Promise<HelpdeskTicketDomain> {
  const ticket = await repository.findById(id);
  if (!ticket) {
    throw new NotFoundException('Ticket not found');
  }
  return ticket;
}

export async function loadOwnedTicket(
  repository: HelpdeskRepository,
  user: AuthenticatedUser,
  id: string,
): Promise<HelpdeskTicketDomain> {
  if (user.role !== Role.RESIDENT || !user.flatId) {
    throw new ForbiddenException('Only residents of the flat may do this');
  }
  const ticket = await loadTicket(repository, id);
  if (ticket.flatId !== user.flatId) {
    throw new NotFoundException('Ticket not found');
  }
  return ticket;
}

export async function persistTicket(
  repository: HelpdeskRepository,
  ticket: HelpdeskTicketDomain,
  patch: TicketPatch,
): Promise<HelpdeskTicketDomain> {
  const saved = await repository.updateIfStatus(ticket.id, ticket.status, patch);
  if (!saved) {
    throw new ConflictException('Ticket was updated by another request');
  }
  return saved;
}
