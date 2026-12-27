import type { AmenityBookingStatus } from '../../common/enums/amenity-booking-status.enum.js';

export type AmenityDomain = {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  openMinute: number;
  closeMinute: number;
  slotDurationMinutes: number;
  maxBookingHours: number;
  maxAdvanceDays: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type AmenityDto = AmenityDomain extends infer T
  ? Omit<T, 'createdAt' | 'updatedAt'> & { createdAt: string; updatedAt: string }
  : never;

export type CreateAmenityInput = {
  name: string;
  description?: string | null;
  location?: string | null;
  openMinute: number;
  closeMinute: number;
  slotDurationMinutes?: number;
  maxBookingHours?: number;
  maxAdvanceDays?: number;
};

export type UpdateAmenityInput = Partial<CreateAmenityInput> & {
  isActive?: boolean;
};

export type AmenityBookingDomain = {
  id: string;
  amenityId: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  bookedByUserId: string;
  startsAt: Date;
  endsAt: Date;
  purpose: string | null;
  status: AmenityBookingStatus;
  cancelledByUserId: string | null;
  cancelReason: string | null;
  createdAt: Date;
  viewerFlatId: string | null;
};

export type AmenityBookingDto = {
  id: string;
  amenityId: string;
  startsAt: string;
  endsAt: string;
  status: AmenityBookingStatus;
  isOwnFlat: boolean;
  wing?: string;
  flatNumber?: string;
  purpose?: string | null;
};

export type CreateBookingInput = {
  amenityId: string;
  flatId: string;
  bookedByUserId: string;
  startsAt: Date;
  endsAt: Date;
  purpose: string | null;
};
