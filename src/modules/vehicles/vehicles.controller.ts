import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
  CreateVehicleDto,
  SearchVehicleQueryDto,
  UpdateVehicleDto,
} from './dto/vehicle.dto.js';
import { VehiclesService } from './vehicles.service.js';
import type { VehicleDto } from './vehicles.types.js';

@ApiTags('vehicles')
@ApiBearerAuth()
@Controller('api/v1/vehicles')
@UseGuards(JwtAuthGuard, RbacGuard)
export class VehiclesController {
  constructor(private readonly service: VehiclesService) {}

  @Post()
  @Roles(Role.CHAIRMAN, Role.SECRETARY, Role.RESIDENT)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateVehicleDto,
  ): Promise<VehicleDto> {
    return this.service.create(user, body);
  }

  @Get('search')
  @Roles(Role.GUARD, Role.CHAIRMAN, Role.SECRETARY)
  search(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SearchVehicleQueryDto,
  ): Promise<VehicleDto[]> {
    return this.service.search(user, query.q);
  }

  @Get('my-flat')
  @Roles(Role.RESIDENT)
  myFlat(@CurrentUser() user: AuthenticatedUser): Promise<VehicleDto[]> {
    return this.service.listMyFlat(user);
  }

  @Patch(':id')
  @Roles(Role.CHAIRMAN, Role.SECRETARY, Role.RESIDENT)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateVehicleDto,
  ): Promise<VehicleDto> {
    return this.service.update(user, id, body);
  }

  @Delete(':id')
  @Roles(Role.CHAIRMAN, Role.SECRETARY, Role.RESIDENT)
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.service.remove(user, id);
  }
}
