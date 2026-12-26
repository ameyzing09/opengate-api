import { Module } from '@nestjs/common';
import { RbacGuard } from '../../common/security/rbac.guard.js';
import { AuditModule } from '../../infrastructure/audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AmenitiesController } from './amenities.controller.js';
import { AmenitiesRepository } from './amenities.repository.js';
import { AmenitiesService } from './amenities.service.js';
import { AmenityBookingService } from './amenity-booking.service.js';
import { AmenityBookingsRepository } from './amenity-bookings.repository.js';

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [AmenitiesController],
  providers: [
    AmenitiesService,
    AmenityBookingService,
    AmenitiesRepository,
    AmenityBookingsRepository,
    RbacGuard,
  ],
})
export class AmenitiesModule {}
