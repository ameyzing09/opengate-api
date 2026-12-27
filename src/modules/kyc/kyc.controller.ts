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
  CreateTenantLeaseDto,
  ExpiringLeasesQueryDto,
  ListDocumentsQueryDto,
  ListLeasesQueryDto,
  ReviewKycDocumentDto,
  ReviewLeaseDto,
} from './dto/kyc.dto.js';
import { KycDocumentService } from './kyc-document.service.js';
import { KycLeaseService } from './kyc-lease.service.js';
import type {
  KycDocumentDto,
  LeaseAlertDto,
  TenantLeaseDto,
} from './kyc.types.js';
import { readKycUpload } from './read-kyc-upload.util.js';

const STAFF: Role[] = [Role.RESIDENT, Role.SECRETARY, Role.CHAIRMAN];

@ApiTags('kyc')
@ApiBearerAuth()
@Controller('api/v1/kyc')
@UseGuards(JwtAuthGuard, RbacGuard)
export class KycController {
  constructor(
    private readonly leases: KycLeaseService,
    private readonly documents: KycDocumentService,
  ) {}

  @Post('leases')
  @Roles(...STAFF)
  createLease(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateTenantLeaseDto,
  ): Promise<TenantLeaseDto> {
    return this.leases.create(user, body);
  }

  @Get('leases/expiring')
  @Roles(Role.SECRETARY, Role.CHAIRMAN)
  async expiring(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ExpiringLeasesQueryDto,
  ): Promise<{ data: LeaseAlertDto[] }> {
    return { data: await this.leases.expiring(user, query) };
  }

  @Get('leases')
  @Roles(...STAFF)
  async listLeases(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListLeasesQueryDto,
  ): Promise<{ data: TenantLeaseDto[] }> {
    return { data: await this.leases.list(user, query) };
  }

  @Patch('leases/:id/review')
  @Roles(Role.SECRETARY, Role.CHAIRMAN)
  reviewLease(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReviewLeaseDto,
  ): Promise<TenantLeaseDto> {
    return this.leases.review(user, id, body);
  }

  @Post('documents')
  @Roles(...STAFF)
  @ApiConsumes('multipart/form-data')
  async uploadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
  ): Promise<KycDocumentDto> {
    return this.documents.upload(user, await readKycUpload(req));
  }

  @Get('documents')
  @Roles(...STAFF)
  async listDocuments(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListDocumentsQueryDto,
  ): Promise<{ data: KycDocumentDto[] }> {
    return { data: await this.documents.list(user, query) };
  }

  @Get('documents/:id/file')
  @Roles(...STAFF)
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

  @Patch('documents/:id/review')
  @Roles(Role.SECRETARY, Role.CHAIRMAN)
  reviewDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReviewKycDocumentDto,
  ): Promise<KycDocumentDto> {
    return this.documents.review(user, id, body);
  }
}
