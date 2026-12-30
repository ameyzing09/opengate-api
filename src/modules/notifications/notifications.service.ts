import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { RegisterDeviceDto } from './dto/register-device.dto.js';
import { RevokeDeviceDto } from './dto/revoke-device.dto.js';
import { UserDeviceRoleMapper } from './mappers/user-device-role.mapper.js';
import { NotificationsRepository } from './notifications.repository.js';
import type { UserDeviceDto } from './notifications.types.js';

@Injectable()
export class NotificationsService {
  private readonly mapper = new UserDeviceRoleMapper();

  constructor(private readonly repository: NotificationsRepository) {}

  async register(
    user: AuthenticatedUser,
    dto: RegisterDeviceDto,
  ): Promise<UserDeviceDto> {
    const saved = await this.repository.upsertDevice({
      userId: user.id,
      platform: dto.platform,
      pushToken: dto.pushToken,
      deviceLabel: dto.deviceLabel,
      appRole: user.role,
    });
    return this.mapper.mapForRole(user.role, saved);
  }

  async revoke(
    user: AuthenticatedUser,
    dto: RevokeDeviceDto,
  ): Promise<{ ok: true }> {
    await this.repository.revokeOwnDevice(user.id, dto.pushToken);
    return { ok: true };
  }
}
