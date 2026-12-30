import {
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import { requirePhoneOrEmail } from './domain/contact-normalizer.js';
import { assertStrongPassword } from './domain/password-policy.js';
import type {
  BootstrapSocietyDto,
  FoundingOfficerDto,
} from './dto/bootstrap.dto.js';
import { ImportRepository } from './import.repository.js';
import { BOOTSTRAP_LOCK_KEY } from './onboarding.constants.js';
import type { OnboardingDb } from './onboarding-db.js';
import { OnboardingUserRepository } from './onboarding-user.repository.js';
import { SocietyConfigRepository } from './society-config.repository.js';

@Injectable()
export class BootstrapService {
  constructor(
    private readonly config: SocietyConfigRepository,
    private readonly users: OnboardingUserRepository,
    private readonly imports: ImportRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async bootstrap(dto: BootstrapSocietyDto): Promise<{ societyCode: string }> {
    const chairmanId = await this.config.db().$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${BOOTSTRAP_LOCK_KEY})`;
      await this.assertOpen(tx);
      const chairman = await this.createOfficer(tx, dto.chairman, Role.CHAIRMAN);
      if (dto.secretary) {
        await this.createOfficer(tx, dto.secretary, Role.SECRETARY);
      }
      if (dto.treasurer) {
        await this.createOfficer(tx, dto.treasurer, Role.TREASURER);
      }
      await this.writeConfig(tx, dto, chairman.id);
      await this.writeAmenities(tx, dto);
      return chairman.id;
    });
    await this.audit.record({
      actorId: chairmanId,
      action: 'SOCIETY_BOOTSTRAPPED',
      resource: 'onboarding/bootstrap',
      metadata: { societyCode: dto.societyCode },
    });
    return { societyCode: dto.societyCode };
  }

  private async assertOpen(tx: OnboardingDb): Promise<void> {
    const users = await this.config.countUsers(tx);
    const existing = await this.config.find(tx);
    if (users > 0 || existing?.isBootstrapped) {
      throw new ConflictException({
        code: 'ALREADY_BOOTSTRAPPED',
        message: 'Society is already bootstrapped',
      });
    }
  }

  private async createOfficer(
    tx: OnboardingDb,
    officer: FoundingOfficerDto,
    role: Role,
  ) {
    const contact = requirePhoneOrEmail(officer.phone, officer.email);
    assertStrongPassword(officer.password);
    if (await this.users.findByPhoneOrEmail(contact.phone, contact.email, tx)) {
      throw new ConflictException({
        code: 'IDENTIFIER_TAKEN',
        message: 'Phone or email is already registered',
      });
    }
    return this.users.create(
      {
        displayName: officer.displayName,
        phone: contact.phone,
        email: contact.email,
        passwordHash: await bcrypt.hash(officer.password, 10),
        role,
        flatId: null,
      },
      tx,
    );
  }

  private async writeConfig(
    tx: OnboardingDb,
    dto: BootstrapSocietyDto,
    chairmanId: string,
  ): Promise<void> {
    await this.config.create(
      {
        societyName: dto.societyName,
        societyCode: dto.societyCode,
        registrationNumber: dto.registrationNumber ?? null,
        address: dto.address ?? null,
        publicBaseUrl: dto.publicBaseUrl,
        defaultLocale: dto.defaultLocale ?? 'en',
        gateNames: dto.gateNames,
        selfRegistrationEnabled: dto.selfRegistrationEnabled ?? true,
        isBootstrapped: true,
        bootstrappedAt: new Date(),
        bootstrappedByUserId: chairmanId,
      },
      tx,
    );
  }

  private async writeAmenities(
    tx: OnboardingDb,
    dto: BootstrapSocietyDto,
  ): Promise<void> {
    for (const amenity of dto.amenities ?? []) {
      if (amenity.closeMinute <= amenity.openMinute) {
        continue;
      }
      await this.imports.createAmenity(amenity, tx);
    }
  }
}
