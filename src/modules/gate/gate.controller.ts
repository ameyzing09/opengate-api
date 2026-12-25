import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { Role } from '../../common/enums/role.enum.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { Roles } from '../../common/security/roles.decorator.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { CreateGateEntryDto } from './dto/create-gate-entry.dto.js';
import { GateEntryDecisionDto } from './dto/decision.dto.js';
import { SyncBatchDto } from './dto/sync-batch.dto.js';
import { VerifyGuestPassDto } from './dto/verify-pass.dto.js';
import { GateService } from './gate.service.js';
import type { FlatDirectoryDto, GateEntryDto } from './gate.types.js';

@ApiTags('gate')
@ApiBearerAuth()
@Controller('api/v1/gate')
@UseGuards(JwtAuthGuard, RbacGuard)
export class GateController {
  constructor(private readonly gateService: GateService) {}

  @Get('flats-directory')
  @Roles(Role.GUARD, Role.CHAIRMAN, Role.SECRETARY)
  @ApiOkResponse({ description: 'Privacy-walled flat directory for offline sync' })
  async flatsDirectory(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ items: FlatDirectoryDto[]; updatedAt: string }> {
    const result = await this.gateService.getFlatsDirectory(user.role);
    void reply.header('ETag', result.etag);
    return { items: result.items, updatedAt: result.updatedAt };
  }

  @Post('entries')
  @Roles(Role.GUARD)
  @HttpCode(200)
  async createEntry(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateGateEntryDto,
  ): Promise<GateEntryDto> {
    const { entry } = await this.gateService.createEntry(user, body);
    return entry;
  }

  @Post('entries/sync-batch')
  @Roles(Role.GUARD)
  @HttpCode(200)
  syncBatch(@CurrentUser() user: AuthenticatedUser, @Body() body: SyncBatchDto) {
    return this.gateService.syncBatch(user, body.entries);
  }

  @Post('passes/verify')
  @Roles(Role.GUARD)
  verifyPass(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: VerifyGuestPassDto,
  ): Promise<GateEntryDto> {
    return this.gateService.verifyGuestPass(user, body);
  }

  @Get('entries/pending')
  @Roles(Role.RESIDENT, Role.GUARD)
  listPending(@CurrentUser() user: AuthenticatedUser): Promise<GateEntryDto[]> {
    return this.gateService.listPending(user);
  }

  @Patch('entries/:id/decision')
  @Roles(Role.RESIDENT)
  decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: GateEntryDecisionDto,
  ): Promise<GateEntryDto> {
    return this.gateService.decide(user, id, body);
  }
}
