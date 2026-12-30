import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { requirePhoneOrEmail } from './domain/contact-normalizer.js';
import { maskLoginHint } from './domain/login-hint.js';
import {
  generateGuardToken,
  hashOnboardingSecret,
} from './domain/onboarding-code.js';
import { encodeGuardQr } from './domain/onboarding-qr.js';
import { assertGuardPin } from './domain/password-policy.js';
import type { CreateGuardDto } from './dto/onboarding-committee.dto.js';
import { GuardTokenRepository } from './guard-token.repository.js';
import { GUARD_TOKEN_TTL_MS } from './onboarding.constants.js';
import { OnboardingUserRepository } from './onboarding-user.repository.js';
import { SocietyConfigRepository } from './society-config.repository.js';

@Injectable()
export class GuardProvisionService {
  constructor(
    private readonly users: OnboardingUserRepository,
    private readonly tokens: GuardTokenRepository,
    private readonly config: SocietyConfigRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async createGuard(
    user: AuthenticatedUser,
    dto: CreateGuardDto,
  ): Promise<{ id: string; displayName: string }> {
    const contact = requirePhoneOrEmail(dto.phone, dto.email);
    assertGuardPin(dto.pin);
    if (await this.users.findByPhoneOrEmail(contact.phone, contact.email)) {
      throw new ConflictException({
        code: 'IDENTIFIER_TAKEN',
        message: 'Phone or email is already registered',
      });
    }
    const created = await this.users.create({
      displayName: dto.displayName,
      phone: contact.phone,
      email: contact.email,
      passwordHash: await bcrypt.hash(dto.pin, 10),
      role: Role.GUARD,
      flatId: null,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'GUARD_CREATED',
      resource: `onboarding/guards/${created.id}`,
      metadata: { guardUserId: created.id },
    });
    return { id: created.id, displayName: created.displayName };
  }

  async issueQr(
    user: AuthenticatedUser,
    guardId: string,
  ): Promise<{ guardQrPayload: string; expiresAt: string }> {
    const guard = await this.users.findGuard(guardId);
    if (!guard || guard.role !== Role.GUARD) {
      throw new NotFoundException('Guard not found');
    }
    const society = await this.config.find();
    if (!society) {
      throw new NotFoundException('Society is not bootstrapped');
    }
    const rawToken = generateGuardToken();
    const expiresAt = new Date(Date.now() + GUARD_TOKEN_TTL_MS);
    await this.tokens.create({
      guardUserId: guard.id,
      tokenHash: hashOnboardingSecret(rawToken),
      expiresAt,
      createdByUserId: user.id,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'GUARD_PROVISION_QR_ISSUED',
      resource: `onboarding/guards/${guard.id}`,
      metadata: { guardUserId: guard.id },
    });
    return {
      guardQrPayload: encodeGuardQr({
        publicBaseUrl: society.publicBaseUrl,
        societyCode: society.societyCode,
        rawToken,
      }),
      expiresAt: expiresAt.toISOString(),
    };
  }

  async redeem(token: string): Promise<{
    societyName: string;
    guardDisplayName: string;
    loginIdentifierHint: string;
  }> {
    return this.config.db().$transaction(async (tx) => {
      const stored = await this.tokens.findByHash(hashOnboardingSecret(token), tx);
      if (!stored || stored.usedAt || stored.expiresAt.getTime() <= Date.now()) {
        throw new NotFoundException('Provision token is invalid');
      }
      const guard = await this.users.findGuard(stored.guardUserId);
      const society = await this.config.find(tx);
      if (!guard || !society) {
        throw new NotFoundException('Provision token is invalid');
      }
      const claimed = await this.tokens.markUsed(stored.id, tx);
      if (!claimed) {
        throw new NotFoundException('Provision token is invalid');
      }
      return {
        societyName: society.societyName,
        guardDisplayName: guard.displayName,
        loginIdentifierHint: maskLoginHint(guard.phone, guard.email),
      };
    });
  }
}
