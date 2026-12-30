import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  RegistrationRequestStatus,
  RegistrationResidentType,
  ReviewDecision,
} from '../../common/enums/onboarding.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import {
  NOTIFICATION_DISPATCHER,
  type INotificationDispatcher,
} from '../../common/interfaces/notification.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import type { ReviewRequestDto } from './dto/onboarding-committee.dto.js';
import type { OnboardingDb } from './onboarding-db.js';
import { OnboardingUserRepository } from './onboarding-user.repository.js';
import type { RegistrationRequestDomain } from './onboarding.types.js';
import { RegistrationRepository } from './registration.repository.js';

@Injectable()
export class RegistrationReviewService {
  constructor(
    private readonly requests: RegistrationRepository,
    private readonly users: OnboardingUserRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
    @Inject(NOTIFICATION_DISPATCHER)
    private readonly notifications: INotificationDispatcher,
  ) {}

  async apply(
    tx: OnboardingDb,
    user: AuthenticatedUser,
    id: string,
    dto: ReviewRequestDto,
  ): Promise<RegistrationRequestDomain> {
    const row = await this.requirePending(tx, id);
    if (dto.decision === ReviewDecision.REJECT) {
      return this.reject(tx, user, row, dto.rejectionReason);
    }
    return this.approve(tx, user, row);
  }

  async afterReview(
    user: AuthenticatedUser,
    row: RegistrationRequestDomain,
    decision: ReviewDecision,
  ): Promise<void> {
    await this.audit.record({
      actorId: user.id,
      action: 'RESIDENT_REGISTRATION_REVIEWED',
      resource: `onboarding/requests/${row.id}`,
      metadata: { requestId: row.id, decision, status: row.status },
    });
    if (decision === ReviewDecision.APPROVE) {
      await this.notifyApproved(row);
    }
  }

  private async requirePending(
    tx: OnboardingDb,
    id: string,
  ): Promise<RegistrationRequestDomain> {
    const row = await this.requests.findById(id, tx);
    if (!row) {
      throw new NotFoundException('Registration request not found');
    }
    if (row.status !== RegistrationRequestStatus.PENDING) {
      throw new ConflictException({
        code: 'REQUEST_ALREADY_REVIEWED',
        message: 'Registration request is no longer pending',
      });
    }
    return row;
  }

  private async approve(
    tx: OnboardingDb,
    user: AuthenticatedUser,
    row: RegistrationRequestDomain,
  ): Promise<RegistrationRequestDomain> {
    if (await this.users.findByPhoneOrEmail(row.phone, row.email, tx)) {
      throw new ConflictException({
        code: 'IDENTIFIER_TAKEN',
        message: 'Phone or email is already registered',
      });
    }
    await this.persistApprovedResident(tx, row);
    await this.requests.markReviewed(
      row.id,
      {
        status: RegistrationRequestStatus.APPROVED,
        reviewedByUserId: user.id,
        rejectionReason: null,
      },
      tx,
    );
    return { ...row, status: RegistrationRequestStatus.APPROVED };
  }

  private async persistApprovedResident(
    tx: OnboardingDb,
    row: RegistrationRequestDomain,
  ): Promise<void> {
    await this.users.create(
      {
        displayName: row.displayName,
        phone: row.phone,
        email: row.email,
        passwordHash: row.passwordHash,
        role: Role.RESIDENT,
        flatId: row.flatId,
      },
      tx,
    );
    await this.requests.ensureMember(
      row.flatId,
      row.displayName,
      row.phone,
      memberRelation(row.residentType),
      tx,
    );
  }

  private async reject(
    tx: OnboardingDb,
    user: AuthenticatedUser,
    row: RegistrationRequestDomain,
    reason: string | undefined,
  ): Promise<RegistrationRequestDomain> {
    const rejectionReason = reason?.trim() ?? '';
    if (!rejectionReason) {
      throw new BadRequestException({
        code: 'REJECTION_REASON_REQUIRED',
        message: 'rejectionReason is required',
      });
    }
    await this.requests.markReviewed(
      row.id,
      {
        status: RegistrationRequestStatus.REJECTED,
        reviewedByUserId: user.id,
        rejectionReason,
      },
      tx,
    );
    return {
      ...row,
      status: RegistrationRequestStatus.REJECTED,
      rejectionReason,
    };
  }

  private async notifyApproved(row: RegistrationRequestDomain): Promise<void> {
    const recipient = row.email ?? row.phone;
    if (!recipient) {
      return;
    }
    await this.notifications.dispatch({
      channel: row.email ? 'email' : 'sms',
      recipient,
      templateId: 'REGISTRATION_APPROVED',
      data: { requestId: row.id },
    });
  }
}

function memberRelation(
  residentType: RegistrationResidentType,
): 'OWNER' | 'TENANT' | 'OTHER' {
  if (residentType === RegistrationResidentType.TENANT) {
    return 'TENANT';
  }
  if (residentType === RegistrationResidentType.FAMILY_MEMBER) {
    return 'OTHER';
  }
  return 'OWNER';
}
