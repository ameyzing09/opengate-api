import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
import { DailyHelpAttendanceService } from './daily-help-attendance.service.js';
import { DailyHelpService } from './daily-help.service.js';
import type { AttendanceDto, DailyHelpDto } from './daily-help.types.js';
import {
  CheckInOutDto,
  CreateDailyHelpDto,
  LinkFlatDto,
} from './dto/daily-help.dto.js';

@ApiTags('daily-help')
@ApiBearerAuth()
@Controller('api/v1/daily-help')
@UseGuards(JwtAuthGuard, RbacGuard)
export class DailyHelpController {
  constructor(
    private readonly service: DailyHelpService,
    private readonly attendance: DailyHelpAttendanceService,
  ) {}

  @Post()
  @Roles(Role.CHAIRMAN, Role.SECRETARY)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateDailyHelpDto,
  ): Promise<DailyHelpDto> {
    return this.service.create(user, body);
  }

  @Get()
  @Roles(Role.GUARD, Role.RESIDENT, Role.CHAIRMAN, Role.SECRETARY)
  list(@CurrentUser() user: AuthenticatedUser): Promise<DailyHelpDto[]> {
    return this.service.list(user);
  }

  @Post('check-in-out')
  @Roles(Role.GUARD)
  @HttpCode(200)
  checkInOut(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CheckInOutDto,
  ): Promise<AttendanceDto> {
    return this.attendance.checkInOut(user, body);
  }

  @Get('my-flat/logs')
  @Roles(Role.RESIDENT)
  myFlatLogs(@CurrentUser() user: AuthenticatedUser): Promise<AttendanceDto[]> {
    return this.attendance.myFlatLogs(user);
  }

  @Post(':id/flats')
  @Roles(Role.CHAIRMAN, Role.SECRETARY, Role.RESIDENT)
  @HttpCode(204)
  async linkFlat(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: LinkFlatDto,
  ): Promise<void> {
    await this.service.linkFlat(user, id, body.flatId);
  }

  @Delete(':id/flats/:flatId')
  @Roles(Role.CHAIRMAN, Role.SECRETARY, Role.RESIDENT)
  @HttpCode(204)
  async unlinkFlat(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('flatId', ParseUUIDPipe) flatId: string,
  ): Promise<void> {
    await this.service.unlinkFlat(user, id, flatId);
  }
}
