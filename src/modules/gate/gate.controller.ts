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
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Role } from '../../common/enums/role.enum.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { Roles } from '../../common/security/roles.decorator.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { CreateGuestPassDto } from './dto/create-guest-pass.dto.js';
import { CreateGateEntryDto } from './dto/create-gate-entry.dto.js';
import { GateEntryDecisionDto } from './dto/decision.dto.js';
import { SyncBatchDto } from './dto/sync-batch.dto.js';
import { VerifyGuestPassDto } from './dto/verify-pass.dto.js';
import { GatePassService } from './gate-pass.service.js';
import { GatePhotoService } from './gate-photo.service.js';
import { readUploadedFile } from './read-upload.util.js';
import { GateService } from './gate.service.js';
import type { GuestPassDto } from './gate-pass.types.js';
import type { FlatDirectoryDto, GateEntryDto } from './gate.types.js';

@ApiTags('gate')
@ApiBearerAuth()
@Controller('api/v1/gate')
@UseGuards(JwtAuthGuard, RbacGuard)
export class GateController {
  constructor(
    private readonly gateService: GateService,
    private readonly passService: GatePassService,
    private readonly photoService: GatePhotoService,
  ) {}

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

  @Post('photos')
  @Roles(Role.GUARD)
  @ApiConsumes('multipart/form-data')
  async uploadPhoto(@Req() req: FastifyRequest): Promise<{ photoObjectKey: string }> {
    return this.photoService.upload(await readUploadedFile(req));
  }

  @Get('entries/:id/photo')
  @Roles(Role.GUARD, Role.RESIDENT, Role.CHAIRMAN, Role.SECRETARY)
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  async getPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const photo = await this.photoService.fetch(user, id);
    void reply
      .header('Content-Type', photo.contentType)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'private, max-age=300')
      .send(photo.body);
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

  @Post('passes')
  @Roles(Role.RESIDENT)
  createPass(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateGuestPassDto,
  ): Promise<GuestPassDto> {
    return this.passService.create(user, body);
  }

  @Get('passes')
  @Roles(Role.RESIDENT)
  listPasses(@CurrentUser() user: AuthenticatedUser): Promise<GuestPassDto[]> {
    return this.passService.list(user);
  }

  @Delete('passes/:id')
  @Roles(Role.RESIDENT)
  revokePass(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GuestPassDto> {
    return this.passService.revoke(user, id);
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
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: GateEntryDecisionDto,
  ): Promise<GateEntryDto> {
    return this.gateService.decide(user, id, body);
  }
}
