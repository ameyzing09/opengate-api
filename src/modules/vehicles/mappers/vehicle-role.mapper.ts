import { Role } from '../../../common/enums/role.enum.js';
import { BaseRoleMapper } from '../../../common/security/privacy-wall.mapper.js';
import type { VehicleDomain, VehicleDto } from '../vehicles.types.js';

export class VehicleRoleMapper extends BaseRoleMapper<VehicleDomain, VehicleDto> {
  mapList(role: Role, items: VehicleDomain[]): VehicleDto[] {
    return items.map((item) => this.mapForRole(role, item));
  }

  protected forCommittee(domain: VehicleDomain): VehicleDto {
    return {
      ...this.forGuard(domain),
      flatId: domain.flatId,
      plateNumber: domain.plateNumber,
      isActive: domain.isActive,
      createdAt: domain.createdAt.toISOString(),
    };
  }

  /**
   * CRITICAL privacy wall: explicit allowlist. No owner name, phone, email or
   * KYC is ever reachable from this projection.
   */
  protected forGuard(domain: VehicleDomain): VehicleDto {
    return {
      id: domain.id,
      displayPlate: domain.displayPlate,
      vehicleType: domain.vehicleType,
      makeModel: domain.makeModel,
      stickerNumber: domain.stickerNumber,
      wing: domain.wing,
      flatNumber: domain.flatNumber,
    };
  }

  protected forResident(domain: VehicleDomain): VehicleDto {
    return {
      ...this.forGuard(domain),
      flatId: domain.flatId,
      isActive: domain.isActive,
      createdAt: domain.createdAt.toISOString(),
    };
  }
}
