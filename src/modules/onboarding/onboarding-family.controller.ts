import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '../../common/enums/role.enum.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { Roles } from '../../common/security/roles.decorator.js';
import { CreateFamilyInviteDto } from './dto/onboarding-committee.dto.js';
import { FamilyInviteService } from './family-invite.service.js';
import type { FamilyInviteDto } from './onboarding.types.js';

@ApiTags('onboarding')
@ApiBearerAuth()
@Controller('api/v1/onboarding/family-invite')
@UseGuards(JwtAuthGuard, RbacGuard)
@Roles(Role.RESIDENT)
export class OnboardingFamilyController {
  constructor(private readonly family: FamilyInviteService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateFamilyInviteDto,
  ) {
    return this.family.create(user, body.maxUses);
  }

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: FamilyInviteDto[] }> {
    return { data: await this.family.list(user) };
  }

  @Delete(':id')
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.family.revoke(user, id);
  }
}
