import { RedactedPhone } from '../../domain/redacted-phone.vo.js';
import { Role } from '../../enums/role.enum.js';
import { BaseRoleMapper } from '../privacy-wall.mapper.js';

export type ResidentProfileDomain = {
  id: string;
  email: string;
  phone: RedactedPhone | null;
};

export type ResidentProfileDto = {
  id: string;
  email?: string;
  phone?: string;
};

export class ResidentProfileMapper extends BaseRoleMapper<
  ResidentProfileDomain,
  ResidentProfileDto
> {
  mapForRole(role: Role, domain: ResidentProfileDomain): ResidentProfileDto {
    const base = super.mapForRole(role, domain);
    if (role === Role.GUARD) {
      return { id: base.id };
    }
    return base;
  }

  protected forCommittee(domain: ResidentProfileDomain): ResidentProfileDto {
    return {
      id: domain.id,
      email: domain.email,
      phone: this.projectPhone(Role.CHAIRMAN, domain.phone),
    };
  }

  protected forGuard(domain: ResidentProfileDomain): ResidentProfileDto {
    return { id: domain.id };
  }

  protected forResident(domain: ResidentProfileDomain): ResidentProfileDto {
    return {
      id: domain.id,
      email: domain.email,
      phone: this.projectPhone(Role.RESIDENT, domain.phone),
    };
  }
}