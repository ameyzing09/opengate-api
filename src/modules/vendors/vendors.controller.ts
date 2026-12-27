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
  CreateAmcContractDto,
  CreateServiceLogDto,
  CreateVendorDto,
  ExpiringAmcQueryDto,
  ListVendorsQueryDto,
  UpdateVendorDto,
} from './dto/vendors.dto.js';
import { VendorContractsService } from './vendor-contracts.service.js';
import { VendorsService } from './vendors.service.js';
import type {
  AmcAlertDto,
  VendorAmcContractDto,
  VendorDto,
  VendorServiceLogDto,
} from './vendors.types.js';

const MC: Role[] = [Role.CHAIRMAN, Role.SECRETARY, Role.TREASURER];
const WRITERS: Role[] = [Role.CHAIRMAN, Role.SECRETARY];

@ApiTags('vendors')
@ApiBearerAuth()
@Controller('api/v1/vendors')
@UseGuards(JwtAuthGuard, RbacGuard)
export class VendorsController {
  constructor(
    private readonly vendors: VendorsService,
    private readonly contracts: VendorContractsService,
  ) {}

  @Get()
  @Roles(...MC)
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListVendorsQueryDto,
  ): Promise<{ data: VendorDto[] }> {
    return { data: await this.vendors.list(user, query) };
  }

  @Post()
  @Roles(...WRITERS)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateVendorDto,
  ): Promise<VendorDto> {
    return this.vendors.create(user, body);
  }

  @Get('amc/expiring')
  @Roles(...MC)
  async expiring(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ExpiringAmcQueryDto,
  ): Promise<{ data: AmcAlertDto[] }> {
    return { data: await this.contracts.expiring(user, query) };
  }

  @Patch(':id')
  @Roles(...WRITERS)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateVendorDto,
  ): Promise<VendorDto> {
    return this.vendors.update(user, id, body);
  }

  @Get(':id/contracts')
  @Roles(...MC)
  async listContracts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ data: VendorAmcContractDto[] }> {
    return { data: await this.contracts.listContracts(user, id) };
  }

  @Post(':id/contracts')
  @Roles(...WRITERS)
  createContract(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateAmcContractDto,
  ): Promise<VendorAmcContractDto> {
    return this.contracts.createContract(user, id, body);
  }

  @Get(':id/service-logs')
  @Roles(...MC)
  async listLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ data: VendorServiceLogDto[] }> {
    return { data: await this.contracts.listLogs(user, id) };
  }

  @Post(':id/service-logs')
  @Roles(...WRITERS)
  createLog(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateServiceLogDto,
  ): Promise<VendorServiceLogDto> {
    return this.contracts.createLog(user, id, body);
  }
}
