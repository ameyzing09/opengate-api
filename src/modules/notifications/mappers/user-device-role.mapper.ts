import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type { UserDeviceDomain, UserDeviceDto } from '../notifications.types.js';

export class UserDeviceRoleMapper extends BaseRoleMapper<
  UserDeviceDomain,
  UserDeviceDto
> {
  protected forCommittee(domain: UserDeviceDomain): UserDeviceDto {
    return this.project(domain);
  }

  protected forGuard(domain: UserDeviceDomain): UserDeviceDto {
    return this.project(domain);
  }

  protected forResident(domain: UserDeviceDomain): UserDeviceDto {
    return this.project(domain);
  }

  private project(domain: UserDeviceDomain): UserDeviceDto {
    const dto: UserDeviceDto = {
      id: domain.id,
      platform: domain.platform,
      appRole: domain.appRole,
      lastSeenAt: domain.lastSeenAt.toISOString(),
      revoked: domain.revokedAt !== null,
    };
    if (domain.deviceLabel) {
      dto.deviceLabel = domain.deviceLabel;
    }
    return dto;
  }
}
