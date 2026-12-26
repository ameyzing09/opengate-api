import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '../../common/enums/role.enum.js';
import type { Paginated } from '../../common/pagination/paginated.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { Roles } from '../../common/security/roles.decorator.js';
import { AuditLogsService } from './audit-logs.service.js';
import type { AuditLogDto } from './audit-logs.types.js';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto.js';

/** Read-only by design: no POST / PATCH / DELETE routes may be added here. */
@ApiTags('audit')
@ApiBearerAuth()
@Controller('api/v1/audit-logs')
@UseGuards(JwtAuthGuard, RbacGuard)
@Roles(Role.CHAIRMAN)
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @ApiOkResponse({ description: 'Immutable audit trail, newest first' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListAuditLogsQueryDto,
  ): Promise<Paginated<AuditLogDto>> {
    return this.auditLogsService.list(user, query);
  }
}
