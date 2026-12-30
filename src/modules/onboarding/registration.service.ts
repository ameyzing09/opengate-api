import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import {
  RegistrationRequestStatus,
  ReviewDecision,
} from '../../common/enums/onboarding.enum.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { requirePhoneOrEmail } from './domain/contact-normalizer.js';
import { assertStrongPassword } from './domain/password-policy.js';
import type { RegisterRequestDto } from './dto/activate.dto.js';
import type { ReviewRequestDto } from './dto/onboarding-committee.dto.js';
import { OnboardingRoleMapper } from './mappers/onboarding-role.mapper.js';
import { OnboardingFlatRepository } from './onboarding-flat.repository.js';
import type { RegistrationRequestDto } from './onboarding.types.js';
import { RegistrationRepository } from './registration.repository.js';
import { RegistrationReviewService } from './registration-review.service.js';
import { SocietyConfigRepository } from './society-config.repository.js';

@Injectable()
export class RegistrationService {
  private readonly mapper = new OnboardingRoleMapper();

  constructor(
    private readonly config: SocietyConfigRepository,
    private readonly flats: OnboardingFlatRepository,
    private readonly requests: RegistrationRepository,
    private readonly reviews: RegistrationReviewService,
  ) {}

  async submit(
    dto: RegisterRequestDto,
  ): Promise<{ requestId: string; status: 'PENDING' }> {
    await this.assertSelfRegistration();
    const contact = requirePhoneOrEmail(dto.phone, dto.email);
    assertStrongPassword(dto.password);
    const flat = await this.flats.findByWingNumber(
      dto.wing.trim().toUpperCase(),
      dto.flatNumber.trim(),
    );
    if (!flat) {
      throw new NotFoundException('Flat not found');
    }
    const created = await this.requests.create({
      flatId: flat.id,
      displayName: dto.displayName,
      phone: contact.phone,
      email: contact.email,
      passwordHash: await bcrypt.hash(dto.password, 10),
      residentType: dto.residentType,
    });
    return { requestId: created.id, status: 'PENDING' };
  }

  async list(
    user: AuthenticatedUser,
    status?: RegistrationRequestStatus,
  ): Promise<RegistrationRequestDto[]> {
    const rows = await this.requests.list(status);
    return this.mapper.mapRequestList(user.role, rows);
  }

  async review(
    user: AuthenticatedUser,
    id: string,
    dto: ReviewRequestDto,
  ): Promise<RegistrationRequestDto> {
    const updated = await this.config.db().$transaction((tx) =>
      this.reviews.apply(tx, user, id, dto),
    );
    await this.reviews.afterReview(user, updated, dto.decision);
    return this.mapper.mapForRole(user.role, updated);
  }

  async bulkApprove(
    user: AuthenticatedUser,
    requestIds: string[],
  ): Promise<{ approvedCount: number }> {
    const updated = await this.config.db().$transaction(async (tx) => {
      const rows = [];
      for (const id of requestIds) {
        rows.push(
          await this.reviews.apply(tx, user, id, {
            decision: ReviewDecision.APPROVE,
          }),
        );
      }
      return rows;
    });
    for (const row of updated) {
      await this.reviews.afterReview(user, row, ReviewDecision.APPROVE);
    }
    return { approvedCount: updated.length };
  }

  private async assertSelfRegistration(): Promise<void> {
    const row = await this.config.find();
    const users = await this.config.countUsers();
    const bootstrapped = Boolean(row?.isBootstrapped) || (!row && users > 0);
    if (!bootstrapped || row?.selfRegistrationEnabled === false) {
      throw new ForbiddenException({
        code: 'SELF_REGISTRATION_DISABLED',
        message: 'Self registration is disabled',
      });
    }
  }
}
