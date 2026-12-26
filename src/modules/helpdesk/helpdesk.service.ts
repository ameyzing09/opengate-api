import {
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { CreateHelpdeskTicketDto } from './dto/helpdesk.dto.js';
import type { ListHelpdeskTicketsQueryDto } from './dto/helpdesk.dto.js';
import { HelpdeskPhotoService } from './helpdesk-photo.service.js';
import { HelpdeskRepository } from './helpdesk.repository.js';
import { HelpdeskRoleMapper } from './mappers/helpdesk-role.mapper.js';
import type { HelpdeskTicketDto } from './helpdesk.types.js';

const COMMITTEE: readonly Role[] = [Role.CHAIRMAN, Role.SECRETARY];

@Injectable()
export class HelpdeskService {
  private readonly mapper = new HelpdeskRoleMapper();

  constructor(
    private readonly repository: HelpdeskRepository,
    private readonly photos: HelpdeskPhotoService,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async create(
    user: AuthenticatedUser,
    dto: CreateHelpdeskTicketDto,
  ): Promise<HelpdeskTicketDto> {
    if (user.role !== Role.RESIDENT || !user.flatId) {
      throw new ForbiddenException('Only residents with a flat may raise tickets');
    }
    const issuePhotoKey = await this.photos.assertStoredKey(dto.issuePhotoKey);
    const record = await this.insertTicket(user, dto, issuePhotoKey);
    await this.audit.record({
      actorId: user.id,
      action: 'HELPDESK_CREATED',
      resource: `helpdesk/tickets/${record.id}`,
      metadata: { ticketId: record.id, flatId: user.flatId },
    });
    return this.mapper.mapForRole(user.role, record);
  }

  async list(
    user: AuthenticatedUser,
    query: ListHelpdeskTicketsQueryDto,
  ): Promise<HelpdeskTicketDto[]> {
    const filter = this.scopeFilter(user, query);
    const rows = await this.repository.list(filter);
    return this.mapper.mapList(user.role, rows);
  }

  private scopeFilter(
    user: AuthenticatedUser,
    query: ListHelpdeskTicketsQueryDto,
  ) {
    if (user.role === Role.RESIDENT) {
      if (!user.flatId) {
        throw new ForbiddenException('Resident has no assigned flat');
      }
      return { flatId: user.flatId, status: query.status, category: query.category };
    }
    if (!COMMITTEE.includes(user.role)) {
      throw new ForbiddenException('Insufficient role for this resource');
    }
    return { status: query.status, category: query.category };
  }

  private async insertTicket(
    user: AuthenticatedUser,
    dto: CreateHelpdeskTicketDto,
    issuePhotoKey: string | null,
  ) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const ticketNumber = await this.repository.nextTicketNumber(
        new Date().getFullYear(),
      );
      try {
        return await this.repository.create({
          ticketNumber,
          flatId: user.flatId as string,
          raisedByUserId: user.id,
          category: dto.category,
          priority: dto.priority,
          title: dto.title,
          description: dto.description,
          issuePhotoKey,
        });
      } catch (error) {
        if (!this.isTicketNumberClash(error) || attempt === 4) {
          throw error;
        }
      }
    }
    throw new Error('Unable to allocate ticket number');
  }

  private isTicketNumberClash(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
