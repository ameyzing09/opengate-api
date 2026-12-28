import {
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
  CreateVendorDto,
  ListVendorsQueryDto,
  UpdateVendorDto,
} from './dto/vendors.dto.js';
import { VendorRoleMapper } from './mappers/vendor-role.mapper.js';
import { assertVendorMc, assertVendorWriter } from './vendors-access.js';
import { VendorsRepository } from './vendors.repository.js';
import type { VendorDto } from './vendors.types.js';

@Injectable()
export class VendorsService {
  private readonly mapper = new VendorRoleMapper();

  constructor(
    private readonly vendors: VendorsRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async list(
    user: AuthenticatedUser,
    query: ListVendorsQueryDto,
  ): Promise<VendorDto[]> {
    assertVendorMc(user);
    const rows = await this.vendors.list({
      serviceCategory: query.serviceCategory,
      q: query.q,
    });
    return this.mapper.mapList(user.role, rows);
  }

  async create(
    user: AuthenticatedUser,
    dto: CreateVendorDto,
  ): Promise<VendorDto> {
    assertVendorWriter(user);
    const record = await this.vendors.create({
      name: dto.name,
      serviceCategory: dto.serviceCategory,
      contactPerson: dto.contactPerson,
      phone: dto.phone,
      email: dto.email ?? null,
      gstNumber: dto.gstNumber ?? null,
    });
    await this.auditVendor(user, record.id);
    return this.mapper.mapForRole(user.role, record);
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateVendorDto,
  ): Promise<VendorDto> {
    assertVendorWriter(user);
    await this.requireVendor(id);
    const record = await this.vendors.update(id, dto);
    await this.auditVendor(user, record.id);
    return this.mapper.mapForRole(user.role, record);
  }

  async requireVendor(id: string): Promise<void> {
    if (!(await this.vendors.findById(id))) {
      throw new NotFoundException('Vendor not found');
    }
  }

  private async auditVendor(
    user: AuthenticatedUser,
    vendorId: string,
  ): Promise<void> {
    await this.audit.record({
      actorId: user.id,
      action: 'VENDOR_UPDATED',
      resource: `vendors/${vendorId}`,
      metadata: { vendorId },
    });
  }
}
