import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GateEntryStatus } from '../../common/enums/gate-entry-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { DomainTransitionException } from './domain/domain-transition.exception.js';
import { GateEntryEntity } from './domain/gate-entry.entity.js';
import { GateEntryDecisionDto } from './dto/decision.dto.js';
import { GateRepository } from './gate.repository.js';
import type { GateEntryDto } from './gate.types.js';
import { GateEntryRoleMapper } from './mappers/gate-entry-role.mapper.js';

@Injectable()
export class GateDecisionService {
  private readonly entryMapper = new GateEntryRoleMapper();

  constructor(
    private readonly gateRepository: GateRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async decide(
    resident: AuthenticatedUser,
    entryId: string,
    dto: GateEntryDecisionDto,
  ): Promise<GateEntryDto> {
    if (resident.role !== Role.RESIDENT || !resident.flatId) {
      throw new ForbiddenException('Only residents may decide entries');
    }
    if (
      dto.status !== GateEntryStatus.APPROVED &&
      dto.status !== GateEntryStatus.DENIED &&
      dto.status !== GateEntryStatus.LEAVE_AT_GATE
    ) {
      throw new BadRequestException('Invalid decision status');
    }
    const entry = await this.gateRepository.findEntryById(entryId);
    if (!entry) {
      throw new NotFoundException('Gate entry not found');
    }
    if (entry.flatId !== resident.flatId) {
      throw new ForbiddenException('Entry does not belong to your flat');
    }
    const entity = GateEntryEntity.fromProps({
      id: entry.id,
      status: entry.status,
      entryType: entry.entryType,
    });
    try {
      if (dto.status === GateEntryStatus.APPROVED) {
        entity.approve();
      } else if (dto.status === GateEntryStatus.DENIED) {
        entity.deny();
      } else {
        entity.leaveAtGate();
      }
    } catch (error) {
      if (error instanceof DomainTransitionException) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
    const updated = await this.gateRepository.updateEntryStatus({
      id: entry.id,
      status: entity.status,
      decidedByResidentId: resident.id,
      decidedAt: new Date(),
    });
    if (!updated) {
      throw new ConflictException('Entry is no longer pending');
    }
    await this.audit.record({
      actorId: resident.id,
      action: 'GATE_ENTRY_DECISION',
      resource: `gate/entries/${entry.id}`,
      metadata: { status: entity.status, flatId: entry.flatId },
    });
    return this.entryMapper.mapForRole(Role.RESIDENT, updated);
  }
}