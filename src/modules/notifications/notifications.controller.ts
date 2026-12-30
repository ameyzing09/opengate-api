import { Body, Controller, Delete, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { ALL_ROLES, Roles } from '../../common/security/roles.decorator.js';
import { RegisterDeviceDto } from './dto/register-device.dto.js';
import { RevokeDeviceDto } from './dto/revoke-device.dto.js';
import { NotificationsService } from './notifications.service.js';
import type { UserDeviceDto } from './notifications.types.js';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('api/v1/notifications')
@UseGuards(JwtAuthGuard, RbacGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Post('devices')
  @Roles(...ALL_ROLES)
  register(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: RegisterDeviceDto,
  ): Promise<UserDeviceDto> {
    return this.notifications.register(user, body);
  }

  @Delete('devices')
  @Roles(...ALL_ROLES)
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: RevokeDeviceDto,
  ): Promise<{ ok: true }> {
    return this.notifications.revoke(user, body);
  }
}
