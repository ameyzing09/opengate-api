import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import type { FastifyReply } from 'fastify';
import { OccupancyStatus } from '../../common/enums/occupancy-status.enum.js';
import { ActivationMode } from '../../common/enums/onboarding.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthClientMode } from '../auth/auth-client.js';
import { AuthSessionService } from '../auth/auth-session.service.js';
import type { LoginResponseDto } from '../auth/auth.types.js';
import {
  assertFamilyInviteUsable,
  assertFlatInviteUsable,
} from './domain/activation-rules.js';
import { requirePhoneOrEmail } from './domain/contact-normalizer.js';
import {
  hashOnboardingSecret,
  normalizeCrockfordCode,
} from './domain/onboarding-code.js';
import { assertStrongPassword } from './domain/password-policy.js';
import type { ActivateAccountDto } from './dto/activate.dto.js';
import { InviteRepository } from './invite.repository.js';
import { RegistrationRepository } from './registration.repository.js';
import type { OnboardingDb } from './onboarding-db.js';
import { OnboardingFlatRepository } from './onboarding-flat.repository.js';
import { OnboardingUserRepository } from './onboarding-user.repository.js';
import { SocietyConfigRepository } from './society-config.repository.js';
import type { CreatedUserRecord } from './onboarding.types.js';

@Injectable()
export class ActivationService {
  constructor(
    private readonly config: SocietyConfigRepository,
    private readonly flats: OnboardingFlatRepository,
    private readonly invites: InviteRepository,
    private readonly users: OnboardingUserRepository,
    private readonly requests: RegistrationRepository,
    private readonly sessions: AuthSessionService,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async activate(
    dto: ActivateAccountDto,
    reply: FastifyReply,
    mode: AuthClientMode,
  ): Promise<LoginResponseDto> {
    const contact = requirePhoneOrEmail(dto.phone, dto.email);
    assertStrongPassword(dto.password);
    const user = await this.config.db().$transaction((tx) =>
      this.activateInTx(tx, dto, contact.phone, contact.email),
    );
    await this.audit.record({
      actorId: user.id,
      action:
        dto.mode === ActivationMode.FLAT_INVITE
          ? 'FLAT_ACTIVATED'
          : 'FAMILY_MEMBER_JOINED',
      resource: `onboarding/activate/${user.id}`,
      metadata: { mode: dto.mode, flatId: user.flatId },
    });
    return this.sessions.issueSession(user, dto.deviceLabel, reply, mode);
  }

  private async activateInTx(
    tx: OnboardingDb,
    dto: ActivateAccountDto,
    phone: string | null,
    email: string | null,
  ): Promise<CreatedUserRecord> {
    const flat = await this.requireFlat(tx, dto);
    if (await this.users.findByPhoneOrEmail(phone, email, tx)) {
      throw new ConflictException({
        code: 'IDENTIFIER_TAKEN',
        message: 'Phone or email is already registered',
      });
    }
    const codeHash = hashOnboardingSecret(normalizeCrockfordCode(dto.code));
    const inviteId = await this.consumeInvite(tx, dto.mode, flat.id, codeHash);
    const user = await this.createResident(tx, dto, phone, email, flat.id);
    await this.finalizeFlatInvite(tx, dto.mode, inviteId, user.id);
    await this.flats.setOccupancy(flat.id, OccupancyStatus.OCCUPIED, tx);
    await this.requests.ensureMember(
      flat.id,
      dto.displayName,
      phone,
      dto.mode === ActivationMode.FAMILY_JOIN ? 'OTHER' : 'OWNER',
      tx,
    );
    return user;
  }

  private async createResident(
    tx: OnboardingDb,
    dto: ActivateAccountDto,
    phone: string | null,
    email: string | null,
    flatId: string,
  ): Promise<CreatedUserRecord> {
    return this.users.create(
      {
        displayName: dto.displayName,
        phone,
        email,
        passwordHash: await bcrypt.hash(dto.password, 10),
        role: Role.RESIDENT,
        flatId,
      },
      tx,
    );
  }

  private async finalizeFlatInvite(
    tx: OnboardingDb,
    mode: ActivationMode,
    inviteId: string,
    userId: string,
  ): Promise<void> {
    if (mode !== ActivationMode.FLAT_INVITE) {
      return;
    }
    const marked = await this.invites.markFlatInviteUsed(inviteId, userId, tx);
    if (!marked) {
      throw new ConflictException({
        code: 'INVITE_USED',
        message: 'Activation invite has already been used',
      });
    }
  }

  private async requireFlat(tx: OnboardingDb, dto: ActivateAccountDto) {
    const flat = await this.flats.findByWingNumber(
      dto.wing.trim().toUpperCase(),
      dto.flatNumber.trim(),
      tx,
    );
    if (!flat) {
      throw new NotFoundException('Flat not found');
    }
    return flat;
  }

  private async consumeInvite(
    tx: OnboardingDb,
    mode: ActivationMode,
    flatId: string,
    codeHash: string,
  ): Promise<string> {
    if (mode === ActivationMode.FLAT_INVITE) {
      const invite = await this.invites.findFlatInvite(flatId, codeHash, tx);
      if (!invite) {
        throw new NotFoundException('Invite not found');
      }
      assertFlatInviteUsable(invite, new Date());
      return invite.id;
    }
    const invite = await this.invites.findFamilyInvite(flatId, codeHash, tx);
    if (!invite) {
      throw new NotFoundException('Invite not found');
    }
    assertFamilyInviteUsable(invite, new Date());
    const incremented = await this.invites.incrementFamilyUse(invite.id, tx);
    if (!incremented) {
      throw new ConflictException({
        code: 'INVITE_EXHAUSTED',
        message: 'Family invite has no remaining uses',
      });
    }
    return invite.id;
  }
}
