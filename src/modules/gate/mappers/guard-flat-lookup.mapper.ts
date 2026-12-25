import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type { FlatDirectoryDomain, FlatDirectoryDto } from '../gate.types.js';

export class GuardFlatLookupMapper extends BaseRoleMapper<
  FlatDirectoryDomain,
  FlatDirectoryDto
> {
  protected forCommittee(domain: FlatDirectoryDomain): FlatDirectoryDto {
    return this.forGuard(domain);
  }

  protected forGuard(domain: FlatDirectoryDomain): FlatDirectoryDto {
    return {
      flatId: domain.flatId,
      wing: domain.wing,
      flatNumber: domain.flatNumber,
      occupancyStatus: domain.occupancyStatus,
    };
  }

  protected forResident(domain: FlatDirectoryDomain): FlatDirectoryDto {
    return this.forGuard(domain);
  }

  mapList(role: Role, items: FlatDirectoryDomain[]): FlatDirectoryDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }
}
