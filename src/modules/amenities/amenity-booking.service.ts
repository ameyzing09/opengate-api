import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AmenityBookingStatus } from '../../common/enums/amenity-booking-status.enum.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  AUDIT_LOGGER,
  type IAuditLogger,
} from '../../common/interfaces/audit-logger.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { AmenitiesRepository } from './amenities.repository.js';
import { AmenityBookingsRepository } from './amenity-bookings.repository.js';
import { assertBookingWindow } from './amenity-booking.rules.js';
import { istDayBounds } from './amenity-time.util.js';
import type {
  CancelAmenityBookingDto,
  CreateAmenityBookingDto,
} from './dto/amenity.dto.js';
import { AmenityBookingRoleMapper } from './mappers/amenity-booking-role.mapper.js';
import type { AmenityBookingDto } from './amenities.types.js';

const COMMITTEE: readonly Role[] = [Role.CHAIRMAN, Role.SECRETARY];

@Injectable()
export class AmenityBookingService {
  private readonly mapper = new AmenityBookingRoleMapper();

  constructor(
    private readonly amenities: AmenitiesRepository,
    private readonly bookings: AmenityBookingsRepository,
    @Inject(AUDIT_LOGGER) private readonly audit: IAuditLogger,
  ) {}

  async listDay(
    user: AuthenticatedUser,
    amenityId: string,
    date: string,
  ): Promise<AmenityBookingDto[]> {
    if (!(await this.amenities.findById(amenityId))) {
      throw new NotFoundException('Amenity not found');
    }
    const { start, end } = istDayBounds(date);
    const rows = await this.bookings.listConfirmedOnDay(
      amenityId,
      start,
      end,
      user.flatId,
    );
    return this.mapper.mapList(user.role, rows);
  }

  async listMyFlat(user: AuthenticatedUser): Promise<AmenityBookingDto[]> {
    if (!user.flatId) {
      throw new ForbiddenException('Resident has no assigned flat');
    }
    const rows = await this.bookings.listByFlat(user.flatId, user.flatId);
    return this.mapper.mapList(user.role, rows);
  }

  async create(
    user: AuthenticatedUser,
    amenityId: string,
    dto: CreateAmenityBookingDto,
  ): Promise<AmenityBookingDto> {
    if (user.role !== Role.RESIDENT || !user.flatId) {
      throw new ForbiddenException('Only residents with a flat may book');
    }
    const amenity = await this.amenities.findById(amenityId);
    if (!amenity) {
      throw new NotFoundException('Amenity not found');
    }
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    assertBookingWindow(amenity, startsAt, endsAt);
    const saved = await this.bookings.create(
      {
        amenityId,
        flatId: user.flatId,
        bookedByUserId: user.id,
        startsAt,
        endsAt,
        purpose: dto.purpose ?? null,
      },
      user.flatId,
    );
    await this.audit.record({
      actorId: user.id,
      action: 'AMENITY_BOOKED',
      resource: `amenities/bookings/${saved.id}`,
      metadata: { bookingId: saved.id, amenityId, flatId: user.flatId },
    });
    return this.mapper.mapForRole(user.role, saved);
  }

  async cancel(
    user: AuthenticatedUser,
    bookingId: string,
    dto: CancelAmenityBookingDto,
  ): Promise<AmenityBookingDto> {
    const booking = await this.bookings.findById(bookingId, user.flatId);
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    this.assertMayCancel(user, booking.flatId, booking.startsAt, dto.cancelReason);
    if (booking.status !== AmenityBookingStatus.CONFIRMED) {
      throw new ConflictException('Booking is already cancelled');
    }
    const saved = await this.bookings.cancel(
      bookingId,
      user.id,
      dto.cancelReason ?? null,
      user.flatId,
    );
    if (!saved) {
      throw new ConflictException('Booking is already cancelled');
    }
    await this.audit.record({
      actorId: user.id,
      action: 'AMENITY_BOOKING_CANCELLED',
      resource: `amenities/bookings/${bookingId}`,
      metadata: { bookingId },
    });
    return this.mapper.mapForRole(user.role, saved);
  }

  private assertMayCancel(
    user: AuthenticatedUser,
    flatId: string,
    startsAt: Date,
    cancelReason: string | undefined,
  ): void {
    if (startsAt <= new Date()) {
      throw new BadRequestException('Only future bookings may be cancelled');
    }
    if (user.role === Role.RESIDENT) {
      if (!user.flatId || user.flatId !== flatId) {
        throw new NotFoundException('Booking not found');
      }
      return;
    }
    if (!COMMITTEE.includes(user.role)) {
      throw new ForbiddenException('Insufficient role for this resource');
    }
    if (!cancelReason) {
      throw new BadRequestException({
        code: 'CANCEL_REASON_REQUIRED',
        message: 'cancelReason is required for committee cancellations',
      });
    }
  }
}
