import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '../../common/enums/role.enum.js';
import { CurrentUser } from '../../common/security/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/security/jwt-auth.guard.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { Roles } from '../../common/security/roles.decorator.js';
import { AmenityBookingService } from './amenity-booking.service.js';
import { AmenitiesService } from './amenities.service.js';
import type { AmenityBookingDto, AmenityDto } from './amenities.types.js';
import {
  AmenityDayQueryDto,
  CancelAmenityBookingDto,
  CreateAmenityBookingDto,
  CreateAmenityDto,
  ListAmenitiesQueryDto,
  UpdateAmenityDto,
} from './dto/amenity.dto.js';

const VIEWERS: Role[] = [
  Role.RESIDENT,
  Role.SECRETARY,
  Role.CHAIRMAN,
  Role.TREASURER,
];
const CALENDAR: Role[] = [Role.RESIDENT, Role.SECRETARY, Role.CHAIRMAN];

@ApiTags('amenities')
@ApiBearerAuth()
@Controller('api/v1/amenities')
@UseGuards(JwtAuthGuard, RbacGuard)
export class AmenitiesController {
  constructor(
    private readonly amenities: AmenitiesService,
    private readonly bookings: AmenityBookingService,
  ) {}

  @Get()
  @Roles(...VIEWERS)
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListAmenitiesQueryDto,
  ): Promise<{ data: AmenityDto[] }> {
    return {
      data: await this.amenities.list(user, query.includeInactive === true),
    };
  }

  @Post()
  @Roles(Role.CHAIRMAN, Role.SECRETARY)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateAmenityDto,
  ): Promise<AmenityDto> {
    return this.amenities.create(user, body);
  }

  @Get('bookings/my-flat')
  @Roles(Role.RESIDENT)
  async myFlat(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ data: AmenityBookingDto[] }> {
    return { data: await this.bookings.listMyFlat(user) };
  }

  @Patch('bookings/:bookingId/cancel')
  @Roles(...CALENDAR)
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body() body: CancelAmenityBookingDto,
  ): Promise<AmenityBookingDto> {
    return this.bookings.cancel(user, bookingId, body);
  }

  @Patch(':id')
  @Roles(Role.CHAIRMAN, Role.SECRETARY)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAmenityDto,
  ): Promise<AmenityDto> {
    return this.amenities.update(user, id, body);
  }

  @Get(':id/bookings')
  @Roles(...CALENDAR)
  async dayBookings(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: AmenityDayQueryDto,
  ): Promise<{ data: AmenityBookingDto[] }> {
    return { data: await this.bookings.listDay(user, id, query.date) };
  }

  @Post(':id/bookings')
  @Roles(Role.RESIDENT)
  book(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateAmenityBookingDto,
  ): Promise<AmenityBookingDto> {
    return this.bookings.create(user, id, body);
  }
}
