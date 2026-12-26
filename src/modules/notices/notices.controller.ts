import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '../../common/enums/role.enum.js';
import type { Paginated } from '../../common/pagination/paginated.js';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { ALL_ROLES, Roles } from '../../common/security/roles.decorator.js';
import { CreateNoticeDto } from './dto/create-notice.dto.js';
import { NoticesService } from './notices.service.js';
import type { NoticeDto, NoticeReadDto } from './notices.types.js';

@ApiTags('notices')
@ApiBearerAuth()
@Controller('api/v1/notices')
@UseGuards(JwtAuthGuard, RbacGuard)
export class NoticesController {
  constructor(private readonly noticesService: NoticesService) {}

  @Post()
  @Roles(Role.CHAIRMAN, Role.SECRETARY)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateNoticeDto,
  ): Promise<NoticeDto> {
    return this.noticesService.create(user, body);
  }

  @Get()
  @Roles(...ALL_ROLES)
  @ApiOkResponse({ description: 'Pinned first, then newest first' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ): Promise<Paginated<NoticeDto>> {
    return this.noticesService.list(user, query.page, query.limit);
  }

  @Post(':id/read')
  @Roles(...ALL_ROLES)
  @HttpCode(200)
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NoticeReadDto> {
    return this.noticesService.markRead(user, id);
  }
}
