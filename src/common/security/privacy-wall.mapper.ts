import { ForbiddenException } from '@nestjs/common';
import { Role } from '../enums/role.enum.js';
import { RedactedPhone } from '../domain/redacted-phone.vo.js';

export abstract class BaseRoleMapper<TDomain, TDto> {
  mapForRole(role: Role, domain: TDomain): TDto {
    switch (role) {
      case Role.CHAIRMAN:
      case Role.SECRETARY:
      case Role.TREASURER:
        return this.forCommittee(domain);
      case Role.GUARD:
        return this.forGuard(domain);
      case Role.RESIDENT:
        return this.forResident(domain);
      default:
        throw new ForbiddenException('Unsupported role projection');
    }
  }

  protected abstract forCommittee(domain: TDomain): TDto;
  protected abstract forGuard(domain: TDomain): TDto;
  protected abstract forResident(domain: TDomain): TDto;

  protected projectPhone(
    role: Role,
    phone: RedactedPhone | null,
  ): string | undefined {
    if (!phone) {
      return undefined;
    }
    const committee =
      role === Role.CHAIRMAN ||
      role === Role.SECRETARY ||
      role === Role.TREASURER;
    return phone.reveal(committee);
  }
}