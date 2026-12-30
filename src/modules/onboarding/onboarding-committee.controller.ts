import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '../../common/enums/role.enum.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { Roles } from '../../common/security/roles.decorator.js';
import {
  BulkApproveDto,
  CreateGuardDto,
  ListRequestsQueryDto,
  ReviewRequestDto,
  StructurePlanDto,
} from './dto/onboarding-committee.dto.js';
import { GuardProvisionService } from './guard-provision.service.js';
import type { RegistrationRequestDto } from './onboarding.types.js';
import { ReadinessService } from './readiness.service.js';
import type { ReadinessDto } from './readiness.service.js';
import { RegistrationService } from './registration.service.js';
import { StructureService } from './structure.service.js';

const COMMITTEE = [Role.CHAIRMAN, Role.SECRETARY] as const;

@ApiTags('onboarding')
@ApiBearerAuth()
@Controller('api/v1/onboarding')
@UseGuards(JwtAuthGuard, RbacGuard)
@Roles(...COMMITTEE)
export class OnboardingCommitteeController {
  constructor(
    private readonly structure: StructureService,
    private readonly registration: RegistrationService,
    private readonly guards: GuardProvisionService,
    private readonly readiness: ReadinessService,
  ) {}

  @Post('structure/preview')
  previewStructure(@Body() body: StructurePlanDto) {
    return this.structure.preview(body);
  }

  @Post('structure/commit')
  commitStructure(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: StructurePlanDto,
  ) {
    return this.structure.commit(user, body);
  }

  @Get('requests')
  async listRequests(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListRequestsQueryDto,
  ): Promise<{ data: RegistrationRequestDto[] }> {
    return { data: await this.registration.list(user, query.status) };
  }

  @Patch('requests/:id/review')
  reviewRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReviewRequestDto,
  ): Promise<RegistrationRequestDto> {
    return this.registration.review(user, id, body);
  }

  @Post('requests/bulk-approve')
  bulkApprove(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: BulkApproveDto,
  ) {
    return this.registration.bulkApprove(user, body.requestIds);
  }

  @Post('guards')
  createGuard(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateGuardDto,
  ) {
    return this.guards.createGuard(user, body);
  }

  @Post('guards/:id/provision-qr')
  provisionQr(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.guards.issueQr(user, id);
  }

  @Get('readiness')
  getReadiness(): Promise<ReadinessDto> {
    return this.readiness.get();
  }
}
