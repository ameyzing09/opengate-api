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
import { AmenitiesRepository } from './amenities.repository.js';
import type { CreateAmenityDto, UpdateAmenityDto } from './dto/amenity.dto.js';
import { AmenityRoleMapper } from './mappers/amenity-role.mapper.js';
import type { AmenityDto } from './amenities.types.js';

const COMMITTEE: readonly Role[] = [
  Role.CHAIRMAN,
  Role.SECRETARY,
  Role.TREASURER,
];

function nameClash(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
  );
}

@Injectable()
export class AmenitiesService {
  private readonly mapper = new AmenityRoleMapper();

  constructor(
    private readonly repository: AmenitiesRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async list(
    user: AuthenticatedUser,
    includeInactive: boolean,
  ): Promise<AmenityDto[]> {
    const committee = COMMITTEE.includes(user.role);
    if (includeInactive && !committee) {
      throw new ForbiddenException('Only committee may list inactive amenities');
    }
    const rows = await this.repository.list(committee && includeInactive);
    return this.mapper.mapList(user.role, rows);
  }

  async create(
    user: AuthenticatedUser,
    dto: CreateAmenityDto,
  ): Promise<AmenityDto> {
    this.assertHours(dto.openMinute, dto.closeMinute);
    try {
      const saved = await this.repository.create(dto);
      await this.auditChange(user, saved.id, 'AMENITY_CREATED');
      return this.mapper.mapForRole(user.role, saved);
    } catch (error) {
      if (nameClash(error)) {
        throw new ConflictException('Amenity name already exists');
      }
      throw error;
    }
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateAmenityDto,
  ): Promise<AmenityDto> {
    const current = await this.repository.findById(id);
    if (!current) {
      throw new NotFoundException('Amenity not found');
    }
    this.assertHours(
      dto.openMinute ?? current.openMinute,
      dto.closeMinute ?? current.closeMinute,
    );
    try {
      const saved = await this.repository.update(id, dto);
      await this.auditChange(user, id, 'AMENITY_UPDATED');
      return this.mapper.mapForRole(user.role, saved);
    } catch (error) {
      if (nameClash(error)) {
        throw new ConflictException('Amenity name already exists');
      }
      throw error;
    }
  }

  private assertHours(openMinute: number, closeMinute: number): void {
    if (closeMinute <= openMinute) {
      throw new BadRequestException('closeMinute must be after openMinute');
    }
  }

  private auditChange(
    user: AuthenticatedUser,
    amenityId: string,
    action: string,
  ): Promise<void> {
    return this.audit.record({
      actorId: user.id,
      action,
      resource: `amenities/${amenityId}`,
      metadata: { amenityId },
    });
  }
}
