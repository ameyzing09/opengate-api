import { DeliveryPartner } from '../../common/enums/delivery-partner.enum.js';
import { GateEntryStatus } from '../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../common/enums/gate-entry-type.enum.js';
import { OccupancyStatus } from '../../common/enums/occupancy-status.enum.js';

export type FlatDirectoryDomain = {
  flatId: string;
  wing: string;
  flatNumber: string;
  occupancyStatus: OccupancyStatus;
  updatedAt: Date;
};

export type GateEntryDomain = {
  id: string;
  clientIdempotencyKey: string;
  flatId: string;
  wing: string;
  flatNumber: string;
  loggedByGuardId: string;
  decidedByResidentId: string | null;
  entryType: GateEntryType;
  status: GateEntryStatus;
  visitorName: string | null;
  deliveryPartner: DeliveryPartner | null;
  vehicleNumber: string | null;
  note: string | null;
  photoObjectKey: string | null;
  isOfflineCaptured: boolean;
  clientCapturedAt: Date;
  decidedAt: Date | null;
  createdAt: Date;
};

export type CreateGateEntryInput = {
  clientIdempotencyKey: string;
  flatId: string;
  loggedByGuardId: string;
  entryType: GateEntryType;
  visitorName?: string;
  deliveryPartner?: DeliveryPartner;
  vehicleNumber?: string;
  note?: string;
  photoObjectKey?: string;
  isOfflineCaptured: boolean;
  clientCapturedAt: Date;
};

export type GateEntryDto = {
  id: string;
  clientIdempotencyKey: string;
  flatId: string;
  wing?: string;
  flatNumber?: string;
  entryType: GateEntryType;
  status: GateEntryStatus;
  visitorName?: string;
  deliveryPartner?: DeliveryPartner;
  vehicleNumber?: string;
  note?: string;
  hasPhoto: boolean;
  isHighPriority: boolean;
  isOfflineCaptured: boolean;
  clientCapturedAt: string;
  decidedAt?: string;
  createdAt: string;
};

export type FlatDirectoryDto = {
  flatId: string;
  wing: string;
  flatNumber: string;
  occupancyStatus: OccupancyStatus;
};
