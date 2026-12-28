import {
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
  ApiOkResponse,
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
import {
  CreateCommitteeHandoverDto,
  EligibleHandoverUserListDto,
  ListGovernanceDocsQueryDto,
} from './dto/handover.dto.js';
import { HandoverDocumentService } from './handover-document.service.js';
import { HandoverEligibleUsersService } from './handover-eligible-users.service.js';
import { HandoverTransferService } from './handover-transfer.service.js';
import type {
  CommitteeHandoverDto,
  EligibleUserDto,
  GovernanceDocDto,
} from './handover.types.js';
import { readHandoverUpload } from './read-handover-upload.util.js';

const READERS: Role[] = [
  Role.RESIDENT,
  Role.CHAIRMAN,
  Role.SECRETARY,
  Role.TREASURER,
];
const MC: Role[] = [Role.CHAIRMAN, Role.SECRETARY, Role.TREASURER];

@ApiTags('handover')
@ApiBearerAuth()
@Controller('api/v1/handover')
@UseGuards(JwtAuthGuard, RbacGuard)
export class HandoverController {
  constructor(
    private readonly documents: HandoverDocumentService,
    private readonly transfers: HandoverTransferService,
    private readonly eligible: HandoverEligibleUsersService,
  ) {}

  @Get('documents')
  @Roles(...READERS)
  async listDocuments(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListGovernanceDocsQueryDto,
  ): Promise<{ data: GovernanceDocDto[] }> {
    return { data: await this.documents.list(user, query) };
  }

  @Post('documents')
  @Roles(Role.CHAIRMAN, Role.SECRETARY, Role.TREASURER)
  @ApiConsumes('multipart/form-data')
  async uploadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
  ): Promise<GovernanceDocDto> {
    return this.documents.upload(user, await readHandoverUpload(req));
  }

  @Get('documents/:id/file')
  @Roles(...READERS)
  @ApiProduces('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
  async streamDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const file = await this.documents.stream(user, id);
    const safeName = file.fileName.replace(/"/g, '');
    void reply
      .header('Content-Type', file.contentType)
      .header('Content-Disposition', `inline; filename="${safeName}"`)
      .header('Cache-Control', 'no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .send(file.body);
  }

  @Patch('documents/:id/archive')
  @Roles(Role.CHAIRMAN, Role.SECRETARY)
  archiveDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GovernanceDocDto> {
    return this.documents.archive(user, id);
  }

  @Get('eligible-users')
  @Roles(Role.CHAIRMAN)
  @ApiOkResponse({ type: EligibleHandoverUserListDto })
  async listEligibleUsers(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: EligibleUserDto[] }> {
    return { data: await this.eligible.list(user) };
  }

  @Get('transfers')
  @Roles(...MC)
  async listTransfers(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: CommitteeHandoverDto[] }> {
    return { data: await this.transfers.list(user) };
  }

  @Post('transfers')
  @Roles(Role.CHAIRMAN)
  transferOffice(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateCommitteeHandoverDto,
  ): Promise<CommitteeHandoverDto> {
    return this.transfers.transfer(user, body);
  }
}
