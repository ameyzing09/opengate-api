import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Role } from '../../common/enums/role.enum.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { Roles } from '../../common/security/roles.decorator.js';
import { readUploadedFile } from '../gate/read-upload.util.js';
import {
  AssignHelpdeskTicketDto,
  CreateHelpdeskTicketDto,
  ListHelpdeskTicketsQueryDto,
  RateHelpdeskTicketDto,
  ReopenHelpdeskTicketDto,
  UpdateHelpdeskStatusDto,
} from './dto/helpdesk.dto.js';
import { HelpdeskLifecycleService } from './helpdesk-lifecycle.service.js';
import {
  HelpdeskPhotoService,
  type HelpdeskPhotoKind,
} from './helpdesk-photo.service.js';
import { HelpdeskService } from './helpdesk.service.js';
import type { HelpdeskTicketDto } from './helpdesk.types.js';

const STAFF: Role[] = [Role.RESIDENT, Role.SECRETARY, Role.CHAIRMAN];

@ApiTags('helpdesk')
@ApiBearerAuth()
@Controller('api/v1/helpdesk')
@UseGuards(JwtAuthGuard, RbacGuard)
export class HelpdeskController {
  constructor(
    private readonly helpdesk: HelpdeskService,
    private readonly lifecycle: HelpdeskLifecycleService,
    private readonly photos: HelpdeskPhotoService,
  ) {}

  @Post('photos')
  @Roles(Role.RESIDENT, Role.SECRETARY, Role.CHAIRMAN)
  @ApiConsumes('multipart/form-data')
  async uploadPhoto(@Req() req: FastifyRequest): Promise<{ photoToken: string }> {
    return this.photos.upload(await readUploadedFile(req));
  }

  @Post('tickets')
  @Roles(Role.RESIDENT)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateHelpdeskTicketDto,
  ): Promise<HelpdeskTicketDto> {
    return this.helpdesk.create(user, body);
  }

  @Get('tickets')
  @Roles(...STAFF)
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListHelpdeskTicketsQueryDto,
  ): Promise<{ data: HelpdeskTicketDto[] }> {
    return { data: await this.helpdesk.list(user, query) };
  }

  @Get('tickets/:id/photos/:kind')
  @Roles(...STAFF)
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  async getPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const photo = await this.photos.fetch(user, id, this.parseKind(kind));
    void reply
      .header('Content-Type', photo.contentType)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'private, max-age=300')
      .send(photo.body);
  }

  @Patch('tickets/:id/assign')
  @Roles(Role.SECRETARY, Role.CHAIRMAN)
  assign(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AssignHelpdeskTicketDto,
  ): Promise<HelpdeskTicketDto> {
    return this.lifecycle.assign(user, id, body);
  }

  @Patch('tickets/:id/status')
  @Roles(Role.SECRETARY, Role.CHAIRMAN)
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateHelpdeskStatusDto,
  ): Promise<HelpdeskTicketDto> {
    return this.lifecycle.updateStatus(user, id, body);
  }

  @Patch('tickets/:id/cancel')
  @Roles(Role.RESIDENT)
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HelpdeskTicketDto> {
    return this.lifecycle.cancel(user, id);
  }

  @Post('tickets/:id/rating')
  @Roles(Role.RESIDENT)
  rate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RateHelpdeskTicketDto,
  ): Promise<HelpdeskTicketDto> {
    return this.lifecycle.rate(user, id, body);
  }

  @Patch('tickets/:id/reopen')
  @Roles(Role.RESIDENT)
  reopen(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReopenHelpdeskTicketDto,
  ): Promise<HelpdeskTicketDto> {
    return this.lifecycle.reopen(user, id, body);
  }

  private parseKind(kind: string): HelpdeskPhotoKind {
    if (kind === 'issue' || kind === 'resolution') {
      return kind;
    }
    throw new BadRequestException('kind must be issue or resolution');
  }
}
