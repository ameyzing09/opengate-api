import {
  Body,
  Controller,
  Get,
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
import { Roles } from '../../common/security/roles.decorator.js';
import { CastVoteDto } from './dto/cast-vote.dto.js';
import { CreatePollDto } from './dto/create-poll.dto.js';
import { PollsService } from './polls.service.js';
import type { PollDto } from './polls.types.js';

@ApiTags('polls')
@ApiBearerAuth()
@Controller('api/v1/polls')
@UseGuards(JwtAuthGuard, RbacGuard)
export class PollsController {
  constructor(private readonly pollsService: PollsService) {}

  @Post()
  @Roles(Role.CHAIRMAN, Role.SECRETARY)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreatePollDto,
  ): Promise<PollDto> {
    return this.pollsService.create(user, body);
  }

  @Get()
  @Roles(Role.RESIDENT, Role.CHAIRMAN, Role.SECRETARY, Role.TREASURER)
  @ApiOkResponse({ description: 'Active and closed polls with tallies' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ): Promise<Paginated<PollDto>> {
    return this.pollsService.list(user, query.page, query.limit);
  }

  @Post(':id/vote')
  @Roles(Role.RESIDENT)
  vote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CastVoteDto,
  ): Promise<PollDto> {
    return this.pollsService.vote(user, id, body);
  }
}
