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
  GenerateBillsDto,
  IssueNocDto,
  LedgerSummaryQueryDto,
  ListBillsQueryDto,
  ListExpensesQueryDto,
  RecordPaymentDto,
} from './dto/ledger.dto.js';
import { LedgerBillsService } from './ledger-bills.service.js';
import { LedgerDefaultersService } from './ledger-defaulters.service.js';
import { LedgerExpensesService } from './ledger-expenses.service.js';
import { LedgerNocService } from './ledger-noc.service.js';
import { readLedgerUpload } from './read-ledger-upload.util.js';
import type {
  DefaulterDto,
  GenerateBillsResult,
  LedgerSummaryDto,
  MaintenanceBillDto,
  MyFlatLedgerDto,
  NocDto,
  SocietyExpenseDto,
} from './ledger.types.js';

const TRANSPARENT: Role[] = [
  Role.RESIDENT,
  Role.TREASURER,
  Role.CHAIRMAN,
  Role.SECRETARY,
];

@ApiTags('ledger')
@ApiBearerAuth()
@Controller('api/v1/ledger')
@UseGuards(JwtAuthGuard, RbacGuard)
export class LedgerController {
  constructor(
    private readonly bills: LedgerBillsService,
    private readonly defaulters: LedgerDefaultersService,
    private readonly expenses: LedgerExpensesService,
    private readonly nocs: LedgerNocService,
  ) {}

  @Get('defaulters')
  @Roles(Role.TREASURER)
  async listDefaulters(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: DefaulterDto[] }> {
    return { data: await this.defaulters.list(user) };
  }

  @Post('bills/generate')
  @Roles(Role.TREASURER)
  generateBills(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: GenerateBillsDto,
  ): Promise<GenerateBillsResult> {
    return this.bills.generate(user, body);
  }

  @Get('bills')
  @Roles(Role.TREASURER, Role.CHAIRMAN)
  async listBills(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListBillsQueryDto,
  ): Promise<{ data: MaintenanceBillDto[] }> {
    return { data: await this.bills.list(user, query) };
  }

  @Patch('bills/:id/payment')
  @Roles(Role.TREASURER)
  recordPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RecordPaymentDto,
  ): Promise<MaintenanceBillDto> {
    return this.bills.recordPayment(user, id, body);
  }

  @Get('my-flat')
  @Roles(Role.RESIDENT)
  myFlat(@CurrentUser() user: AuthenticatedUser): Promise<MyFlatLedgerDto> {
    return this.nocs.myFlat(user);
  }

  @Post('flats/:flatId/noc')
  @Roles(Role.TREASURER)
  issueNoc(
    @CurrentUser() user: AuthenticatedUser,
    @Param('flatId', ParseUUIDPipe) flatId: string,
    @Body() body: IssueNocDto,
  ): Promise<NocDto> {
    return this.nocs.issue(user, flatId, body);
  }

  @Get('nocs')
  @Roles(Role.TREASURER, Role.CHAIRMAN, Role.SECRETARY)
  async listNocs(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: NocDto[] }> {
    return { data: await this.nocs.list(user) };
  }

  @Get('expenses')
  @Roles(...TRANSPARENT)
  async listExpenses(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListExpensesQueryDto,
  ): Promise<{ data: SocietyExpenseDto[] }> {
    return { data: await this.expenses.list(user, query) };
  }

  @Get('summary')
  @Roles(...TRANSPARENT)
  summary(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: LedgerSummaryQueryDto,
  ): Promise<LedgerSummaryDto> {
    return this.expenses.summary(user, query);
  }

  @Post('expenses')
  @Roles(Role.TREASURER)
  @ApiConsumes('application/json', 'multipart/form-data')
  async createExpense(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
  ): Promise<SocietyExpenseDto> {
    if (req.isMultipart()) {
      return this.expenses.createFromMultipart(
        user,
        await readLedgerUpload(req, false),
      );
    }
    return this.expenses.createFromJson(user, req.body);
  }

  @Post('expenses/:id/receipt')
  @Roles(Role.TREASURER)
  @ApiConsumes('multipart/form-data')
  async attachReceipt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: FastifyRequest,
  ): Promise<SocietyExpenseDto> {
    const payload = await readLedgerUpload(req, true);
    return this.expenses.attachReceipt(
      user,
      id,
      payload.file as Buffer,
      payload.fileName,
    );
  }

  @Get('expenses/:id/receipt')
  @Roles(...TRANSPARENT)
  @ApiProduces('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
  async streamReceipt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const file = await this.expenses.streamReceipt(user, id);
    const safeName = file.fileName.replace(/"/g, '');
    void reply
      .header('Content-Type', file.contentType)
      .header('Content-Disposition', `inline; filename="${safeName}"`)
      .header('Cache-Control', 'no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .send(file.body);
  }
}
