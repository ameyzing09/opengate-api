import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import {
  addUtcDays,
  clampWithinDays,
  istDateOnly,
  parseIsoDate,
} from '../../common/time/ist-date.js';
import { toAmcAlert } from './amc-alert.js';
import {
  CreateAmcContractDto,
  CreateServiceLogDto,
  ExpiringAmcQueryDto,
} from './dto/vendors.dto.js';
import { VendorRoleMapper } from './mappers/vendor-role.mapper.js';
import { assertVendorMc, assertVendorWriter } from './vendors-access.js';
import { VendorContractsRepository } from './vendor-contracts.repository.js';
import { VendorsService } from './vendors.service.js';
import type {
  AmcAlertDto,
  VendorAmcContractDto,
  VendorServiceLogDto,
} from './vendors.types.js';

@Injectable()
export class VendorContractsService {
  private readonly mapper = new VendorRoleMapper();

  constructor(
    private readonly contracts: VendorContractsRepository,
    private readonly vendors: VendorsService,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async listContracts(
    user: AuthenticatedUser,
    vendorId: string,
  ): Promise<VendorAmcContractDto[]> {
    assertVendorMc(user);
    await this.vendors.requireVendor(vendorId);
    const rows = await this.contracts.listContracts(vendorId);
    return rows.map((row) => this.mapper.mapContract(user.role, row));
  }

  async createContract(
    user: AuthenticatedUser,
    vendorId: string,
    dto: CreateAmcContractDto,
  ): Promise<VendorAmcContractDto> {
    assertVendorWriter(user);
    await this.vendors.requireVendor(vendorId);
    const start = parseIsoDate(dto.startDate);
    const end = parseIsoDate(dto.endDate);
    if (!(end.getTime() > start.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_CONTRACT_WINDOW',
        message: 'endDate must be after startDate',
      });
    }
    return this.persistContract(user, vendorId, dto, start, end);
  }

  private async persistContract(
    user: AuthenticatedUser,
    vendorId: string,
    dto: CreateAmcContractDto,
    start: Date,
    end: Date,
  ): Promise<VendorAmcContractDto> {
    const record = await this.contracts.createContract({
      vendorId,
      contractTitle: dto.contractTitle,
      startDate: start,
      endDate: end,
      annualCostPaise: dto.annualCostPaise,
      serviceFrequency: dto.serviceFrequency,
      notes: dto.notes ?? null,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'AMC_CONTRACT_CREATED',
      resource: `vendors/${vendorId}/contracts/${record.id}`,
      metadata: { vendorId, contractId: record.id },
    });
    return this.mapper.mapContract(user.role, record);
  }

  async expiring(
    user: AuthenticatedUser,
    query: ExpiringAmcQueryDto,
  ): Promise<AmcAlertDto[]> {
    assertVendorMc(user);
    const withinDays = clampWithinDays(query.withinDays);
    const today = istDateOnly();
    const rows = await this.contracts.listExpiring(
      addUtcDays(today, withinDays),
    );
    return rows.map((row) => toAmcAlert(row, today));
  }

  async listLogs(
    user: AuthenticatedUser,
    vendorId: string,
  ): Promise<VendorServiceLogDto[]> {
    assertVendorMc(user);
    await this.vendors.requireVendor(vendorId);
    const rows = await this.contracts.listLogs(vendorId);
    return rows.map((row) => this.mapper.mapLog(user.role, row));
  }

  async createLog(
    user: AuthenticatedUser,
    vendorId: string,
    dto: CreateServiceLogDto,
  ): Promise<VendorServiceLogDto> {
    assertVendorWriter(user);
    await this.vendors.requireVendor(vendorId);
    await this.assertContract(vendorId, dto.contractId);
    const record = await this.contracts.createLog({
      vendorId,
      contractId: dto.contractId ?? null,
      servicedAt: parseIsoDate(dto.servicedAt),
      summary: dto.summary,
      loggedByUserId: user.id,
    });
    await this.audit.record({
      actorId: user.id,
      action: 'VENDOR_SERVICE_LOGGED',
      resource: `vendors/${vendorId}/service-logs/${record.id}`,
      metadata: { vendorId, logId: record.id },
    });
    return this.mapper.mapLog(user.role, record);
  }

  private async assertContract(
    vendorId: string,
    contractId: string | undefined,
  ): Promise<void> {
    if (!contractId) {
      return;
    }
    const contract = await this.contracts.findContract(contractId);
    if (!contract || contract.vendorId !== vendorId) {
      throw new NotFoundException('AMC contract not found');
    }
  }
}
