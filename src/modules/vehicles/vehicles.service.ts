import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import {
  CreateVehicleDto,
  UpdateVehicleDto,
} from './dto/vehicle.dto.js';
import { VehicleRoleMapper } from './mappers/vehicle-role.mapper.js';
import { formatDisplayPlate, normalizePlate } from './plate.util.js';
import { VehiclesRepository } from './vehicles.repository.js';
import type {
  UpdateVehicleInput,
  VehicleDomain,
  VehicleDto,
} from './vehicles.types.js';

const MIN_SEARCH_LENGTH = 2;

function isCommittee(role: Role): boolean {
  return role === Role.CHAIRMAN || role === Role.SECRETARY;
}

function translateConflict(error: unknown): unknown {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    const target = JSON.stringify(error.meta?.target ?? '');
    const sticker = target.includes('sticker');
    return new ConflictException({
      code: sticker ? 'STICKER_TAKEN' : 'PLATE_EXISTS',
      message: sticker
        ? 'Sticker number is already assigned'
        : 'A vehicle with this plate is already registered',
    });
  }
  return error;
}

@Injectable()
export class VehiclesService {
  private readonly mapper = new VehicleRoleMapper();

  constructor(
    private readonly repository: VehiclesRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async create(
    user: AuthenticatedUser,
    dto: CreateVehicleDto,
  ): Promise<VehicleDto> {
    const flatId = this.resolveFlat(user, dto.flatId);
    this.assertStickerAllowed(user.role, dto.stickerNumber);
    const plateNumber = normalizePlate(dto.plateNumber);
    try {
      const saved = await this.repository.create({
        flatId,
        plateNumber,
        displayPlate: formatDisplayPlate(plateNumber),
        vehicleType: dto.vehicleType,
        makeModel: dto.makeModel,
        stickerNumber: dto.stickerNumber,
      });
      await this.auditChange('VEHICLE_REGISTERED', user, saved.id);
      return this.mapper.mapForRole(user.role, saved);
    } catch (error) {
      throw translateConflict(error);
    }
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateVehicleDto,
  ): Promise<VehicleDto> {
    await this.loadScoped(user, id);
    this.assertStickerAllowed(user.role, dto.stickerNumber);
    const patch: UpdateVehicleInput = {
      vehicleType: dto.vehicleType,
      makeModel: dto.makeModel,
      stickerNumber: dto.stickerNumber,
      isActive: dto.isActive,
    };
    if (dto.plateNumber) {
      patch.plateNumber = normalizePlate(dto.plateNumber);
      patch.displayPlate = formatDisplayPlate(patch.plateNumber);
    }
    try {
      const saved = await this.repository.update(id, patch);
      await this.auditChange('VEHICLE_UPDATED', user, id);
      return this.mapper.mapForRole(user.role, saved);
    } catch (error) {
      throw translateConflict(error);
    }
  }

  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    await this.loadScoped(user, id);
    await this.repository.remove(id);
    await this.auditChange('VEHICLE_REMOVED', user, id);
  }

  async search(user: AuthenticatedUser, q: string): Promise<VehicleDto[]> {
    const normalized = normalizePlate(q);
    if (normalized.length < MIN_SEARCH_LENGTH) {
      throw new BadRequestException('Search needs at least 2 letters or digits');
    }
    const rows = await this.repository.searchByPlate(normalized);
    return this.mapper.mapList(user.role, rows);
  }

  async listMyFlat(user: AuthenticatedUser): Promise<VehicleDto[]> {
    if (!user.flatId) {
      throw new ForbiddenException('Resident has no assigned flat');
    }
    const rows = await this.repository.listByFlat(user.flatId);
    return this.mapper.mapList(user.role, rows);
  }

  private resolveFlat(user: AuthenticatedUser, requested?: string): string {
    if (user.role === Role.RESIDENT) {
      if (!user.flatId || (requested && requested !== user.flatId)) {
        throw new ForbiddenException('Residents may only use their own flat');
      }
      return user.flatId;
    }
    if (!requested) {
      throw new BadRequestException({
        code: 'FLAT_REQUIRED',
        message: 'flatId is required',
      });
    }
    return requested;
  }

  private assertStickerAllowed(role: Role, sticker?: string): void {
    if (sticker !== undefined && !isCommittee(role)) {
      throw new ForbiddenException(
        'Only the committee may assign sticker numbers',
      );
    }
  }

  /** Residents get 404 (not 403) for other flats' vehicles. */
  private async loadScoped(
    user: AuthenticatedUser,
    id: string,
  ): Promise<VehicleDomain> {
    const vehicle = await this.repository.findById(id);
    const outOfScope =
      user.role === Role.RESIDENT && vehicle?.flatId !== user.flatId;
    if (!vehicle || outOfScope) {
      throw new NotFoundException('Vehicle not found');
    }
    return vehicle;
  }

  private auditChange(
    action: string,
    user: AuthenticatedUser,
    vehicleId: string,
  ): Promise<void> {
    return this.audit.record({
      actorId: user.id,
      action,
      resource: `vehicles/${vehicleId}`,
      metadata: { vehicleId },
    });
  }
}
