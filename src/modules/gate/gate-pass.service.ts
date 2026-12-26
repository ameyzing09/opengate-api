import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { CreateGuestPassDto } from './dto/create-guest-pass.dto.js';
import { GatePassRepository } from './gate-pass.repository.js';
import type {
  CreateGuestPassInput,
  GuestPassDomain,
  GuestPassDto,
} from './gate-pass.types.js';
import { GuestPassRoleMapper } from './mappers/guest-pass-role.mapper.js';

export const MAX_PASS_WINDOW_MS = 72 * 60 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

@Injectable()
export class GatePassService {
  private readonly mapper = new GuestPassRoleMapper();

  constructor(
    private readonly passRepository: GatePassRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async create(
    user: AuthenticatedUser,
    dto: CreateGuestPassDto,
  ): Promise<GuestPassDto> {
    const flatId = this.requireResidentFlat(user);
    const validFrom = new Date(dto.validFrom);
    const validUntil = new Date(dto.validUntil);
    this.assertWindow(validFrom, validUntil, new Date());
    const pass = await this.insertWithUniqueOtp({
      flatId,
      createdByUserId: user.id,
      guestName: dto.guestName,
      validFrom,
      validUntil,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'GUEST_PASS_CREATED',
      resource: `gate/passes/${pass.id}`,
      metadata: { passId: pass.id, flatId },
    });
    return this.mapper.mapForRole(Role.RESIDENT, pass);
  }

  async list(user: AuthenticatedUser): Promise<GuestPassDto[]> {
    const flatId = this.requireResidentFlat(user);
    const passes = await this.passRepository.listForFlat(flatId, new Date());
    return this.mapper.mapList(Role.RESIDENT, passes);
  }

  async revoke(user: AuthenticatedUser, id: string): Promise<GuestPassDto> {
    const flatId = this.requireResidentFlat(user);
    // Scoped by flat: other flats' passes are indistinguishable from missing.
    const existing = await this.passRepository.findByIdForFlat(id, flatId);
    if (!existing) {
      throw new NotFoundException('Guest pass not found');
    }
    const revoked = await this.passRepository.revokeUnused(
      id,
      flatId,
      new Date(),
    );
    if (!revoked) {
      throw new ConflictException('Guest pass is already used or revoked');
    }
    await this.audit.record({
      actorId: user.id,
      action: 'GUEST_PASS_REVOKED',
      resource: `gate/passes/${id}`,
      metadata: { passId: id, flatId },
    });
    return this.mapper.mapForRole(Role.RESIDENT, revoked);
  }

  private requireResidentFlat(user: AuthenticatedUser): string {
    if (user.role !== Role.RESIDENT || !user.flatId) {
      throw new ForbiddenException('Only residents with a flat manage passes');
    }
    return user.flatId;
  }

  private assertWindow(from: Date, until: Date, now: Date): void {
    if (until <= from) {
      throw new BadRequestException('validUntil must be after validFrom');
    }
    if (until.getTime() - from.getTime() > MAX_PASS_WINDOW_MS) {
      throw new BadRequestException('Pass window cannot exceed 72 hours');
    }
    if (until <= now) {
      throw new BadRequestException('validUntil must be in the future');
    }
  }

  private async insertWithUniqueOtp(
    base: Omit<CreateGuestPassInput, 'otpCode'>,
  ): Promise<GuestPassDomain> {
    for (let attempt = 0; attempt < MAX_OTP_ATTEMPTS; attempt += 1) {
      try {
        return await this.passRepository.create({
          ...base,
          otpCode: generateOtp(),
        });
      } catch (error) {
        // Partial unique index (flat_id, otp_code) for redeemable passes.
        const collision =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002';
        if (!collision) {
          throw error;
        }
      }
    }
    throw new ConflictException('Could not allocate a unique pass code');
  }
}
