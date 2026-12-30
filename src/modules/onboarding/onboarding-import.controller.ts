import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { Role } from '../../common/enums/role.enum.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { Roles } from '../../common/security/roles.decorator.js';
import { CsvImportDto } from './dto/onboarding-committee.dto.js';
import { readCsvPayload } from './read-csv.util.js';
import { ResidentImportService } from './resident-import.service.js';
import { StaffImportService } from './staff-import.service.js';

@ApiTags('onboarding')
@ApiBearerAuth()
@Controller('api/v1/onboarding/import')
@UseGuards(JwtAuthGuard, RbacGuard)
@Roles(Role.CHAIRMAN, Role.SECRETARY)
export class OnboardingImportController {
  constructor(
    private readonly residents: ResidentImportService,
    private readonly staff: StaffImportService,
  ) {}

  @Post('residents/preview')
  @ApiConsumes('application/json', 'multipart/form-data')
  async previewResidents(@Req() req: FastifyRequest, @Body() body: CsvImportDto) {
    return this.residents.preview(await readCsvPayload(req, body.csv));
  }

  @Post('residents/commit')
  async commitResidents(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
    @Body() body: CsvImportDto,
  ) {
    return this.residents.commit(user, await readCsvPayload(req, body.csv));
  }

  @Post('daily-help/preview')
  async previewHelp(@Req() req: FastifyRequest, @Body() body: CsvImportDto) {
    return this.staff.previewDailyHelp(await readCsvPayload(req, body.csv));
  }

  @Post('daily-help/commit')
  async commitHelp(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
    @Body() body: CsvImportDto,
  ) {
    return this.staff.commitDailyHelp(user, await readCsvPayload(req, body.csv));
  }

  @Post('vehicles/preview')
  async previewVehicles(@Req() req: FastifyRequest, @Body() body: CsvImportDto) {
    return this.staff.previewVehicles(await readCsvPayload(req, body.csv));
  }

  @Post('vehicles/commit')
  async commitVehicles(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
    @Body() body: CsvImportDto,
  ) {
    return this.staff.commitVehicles(user, await readCsvPayload(req, body.csv));
  }
}
