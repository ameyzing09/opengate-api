import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { CreateCommitteeHandoverDto } from './dto/handover.dto.js';
import { assertMcRole } from './handover-access.js';
import { HandoverTransferRepository } from './handover-transfer.repository.js';
import { CommitteeHandoverRoleMapper } from './mappers/committee-handover-role.mapper.js';
import type { CommitteeHandoverDto } from './handover.types.js';

@Injectable()
export class HandoverTransferService {
  private readonly mapper = new CommitteeHandoverRoleMapper();

  constructor(
    private readonly transfers: HandoverTransferRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async list(user: AuthenticatedUser): Promise<CommitteeHandoverDto[]> {
    assertMcRole(user);
    const rows = await this.transfers.list();
    return this.mapper.mapList(user.role, rows);
  }

  async transfer(
    user: AuthenticatedUser,
    dto: CreateCommitteeHandoverDto,
  ): Promise<CommitteeHandoverDto> {
    if (user.role !== Role.CHAIRMAN) {
      throw new ForbiddenException('Insufficient role for this resource');
    }
    if (dto.fromUserId === dto.toUserId) {
      throw new BadRequestException({
        code: 'SAME_USER',
        message: 'fromUserId and toUserId must differ',
      });
    }
    const record = await this.transfers.transfer({
      roleTransferred: dto.roleTransferred,
      fromUserId: dto.fromUserId,
      toUserId: dto.toUserId,
      initiatedByUserId: user.id,
      handoverNote: dto.handoverNote,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'COMMITTEE_HANDOVER',
      resource: `handover/transfers/${record.id}`,
      metadata: {
        handoverId: record.id,
        roleTransferred: record.roleTransferred,
        fromUserId: record.fromUserId,
        toUserId: record.toUserId,
      },
    });
    return this.mapper.mapForRole(user.role, record);
  }
}
