import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { GateEntryStatus } from '../../common/enums/gate-entry-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { GatePushNotifier } from '../notifications/gate-push.notifier.js';
import { DomainTransitionException } from './domain/domain-transition.exception.js';
import { GateEntryEntity } from './domain/gate-entry.entity.js';
import { GateEntryDecisionDto } from './dto/decision.dto.js';
import { GateEventBus } from './gate-event-bus.js';
import { GateRepository } from './gate.repository.js';
import type { GateEntryDomain, GateEntryDto } from './gate.types.js';
import { GateEntryRoleMapper } from './mappers/gate-entry-role.mapper.js';

@Injectable()
export class GateDecisionService {
  private readonly entryMapper = new GateEntryRoleMapper();

  constructor(
    private readonly gateRepository: GateRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
    @Optional() private readonly eventBus?: GateEventBus,
    @Optional() private readonly push?: GatePushNotifier,
  ) {}

  async decide(
    resident: AuthenticatedUser,
    entryId: string,
    dto: GateEntryDecisionDto,
  ): Promise<GateEntryDto> {
    this.assertResident(resident);
    this.assertDecisionStatus(dto.status);
    const entry = await this.loadOwnedPending(resident, entryId);
    const status = this.nextStatus(entry, dto.status);
    const updated = await this.gateRepository.updateEntryStatus({
      id: entry.id,
      status,
      decidedByResidentId: resident.id,
      decidedAt: new Date(),
    });
    if (!updated) {
      throw new ConflictException('Entry is no longer pending');
    }
    await this.afterDecide(resident, entry, updated, status);
    return this.entryMapper.mapForRole(Role.RESIDENT, updated);
  }

  private assertResident(resident: AuthenticatedUser): void {
    if (resident.role !== Role.RESIDENT || !resident.flatId) {
      throw new ForbiddenException('Only residents may decide entries');
    }
  }

  private assertDecisionStatus(status: GateEntryStatus): void {
    if (
      status !== GateEntryStatus.APPROVED &&
      status !== GateEntryStatus.DENIED &&
      status !== GateEntryStatus.LEAVE_AT_GATE
    ) {
      throw new BadRequestException('Invalid decision status');
    }
  }

  private async loadOwnedPending(
    resident: AuthenticatedUser,
    entryId: string,
  ): Promise<GateEntryDomain> {
    const entry = await this.gateRepository.findEntryById(entryId);
    if (!entry) {
      throw new NotFoundException('Gate entry not found');
    }
    if (entry.flatId !== resident.flatId) {
      throw new ForbiddenException('Entry does not belong to your flat');
    }
    return entry;
  }

  private nextStatus(
    entry: GateEntryDomain,
    status: GateEntryStatus,
  ): GateEntryStatus {
    const entity = GateEntryEntity.fromProps({
      id: entry.id,
      status: entry.status,
      entryType: entry.entryType,
    });
    try {
      if (status === GateEntryStatus.APPROVED) {
        entity.approve();
      } else if (status === GateEntryStatus.DENIED) {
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
    return entity.status;
  }

  private async afterDecide(
    resident: AuthenticatedUser,
    entry: GateEntryDomain,
    updated: GateEntryDomain,
    status: GateEntryStatus,
  ): Promise<void> {
    await this.audit.record({
      actorId: resident.id,
      action: 'GATE_ENTRY_DECISION',
      resource: `gate/entries/${entry.id}`,
      metadata: { status, flatId: entry.flatId },
    });
    this.eventBus?.emitDecided(updated);
    void this.push?.notifyResolved(entry.flatId, entry.id, resident.id);
  }
}
