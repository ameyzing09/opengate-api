import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import {
  GuestPassStatus,
  type GuestPassDomain,
  type GuestPassDto,
} from '../gate-pass.types.js';

export function buildPassQrPayload(flatId: string, otpCode: string): string {
  return `OPENGATE:PASS:${flatId}:${otpCode}`;
}

export class GuestPassRoleMapper extends BaseRoleMapper<
  GuestPassDomain,
  GuestPassDto
> {
  constructor(private readonly clock: () => Date = () => new Date()) {
    super();
  }

  mapList(role: Role, passes: GuestPassDomain[]): GuestPassDto[] {
    return passes.map((pass) => this.mapForRole(role, pass));
  }

  protected forResident(domain: GuestPassDomain): GuestPassDto {
    return {
      ...this.base(domain),
      otpCode: domain.otpCode,
      qrPayload: buildPassQrPayload(domain.flatId, domain.otpCode),
    };
  }

  /** OTP / QR secrets are only ever shown to the issuing flat. */
  protected forCommittee(domain: GuestPassDomain): GuestPassDto {
    return this.base(domain);
  }

  protected forGuard(domain: GuestPassDomain): GuestPassDto {
    return this.base(domain);
  }

  private base(domain: GuestPassDomain): GuestPassDto {
    const dto: GuestPassDto = {
      id: domain.id,
      guestName: domain.guestName,
      status: this.statusOf(domain),
      validFrom: domain.validFrom.toISOString(),
      validUntil: domain.validUntil.toISOString(),
      createdAt: domain.createdAt.toISOString(),
    };
    if (domain.usedAt) {
      dto.usedAt = domain.usedAt.toISOString();
    }
    if (domain.revokedAt) {
      dto.revokedAt = domain.revokedAt.toISOString();
    }
    return dto;
  }

  private statusOf(domain: GuestPassDomain): GuestPassStatus {
    const now = this.clock();
    if (domain.revokedAt) {
      return GuestPassStatus.REVOKED;
    }
    if (domain.usedAt) {
      return GuestPassStatus.USED;
    }
    if (domain.validUntil < now) {
      return GuestPassStatus.EXPIRED;
    }
    return domain.validFrom > now
      ? GuestPassStatus.UPCOMING
      : GuestPassStatus.ACTIVE;
  }
}
