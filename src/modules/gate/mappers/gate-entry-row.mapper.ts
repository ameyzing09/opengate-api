import { DeliveryPartner } from '../../../common/enums/delivery-partner.enum.js';
import { GateEntryStatus } from '../../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../../common/enums/gate-entry-type.enum.js';
import type { GateEntryDomain } from '../gate.types.js';

type GateEntryRow = {
  id: string;
  clientIdempotencyKey: string;
  flatId: string;
  loggedByGuardId: string;
  decidedByResidentId: string | null;
  entryType: string;
  status: string;
  visitorName: string | null;
  deliveryPartner: string | null;
  vehicleNumber: string | null;
  note: string | null;
  photoObjectKey: string | null;
  isOfflineCaptured: boolean;
  clientCapturedAt: Date;
  decidedAt: Date | null;
  createdAt: Date;
  flat: { wing: string; flatNumber: string };
};

/** Prisma row -> domain object (storage-layer shape never leaves the repository). */
export function toGateEntryDomain(row: GateEntryRow): GateEntryDomain {
  return {
    id: row.id,
    clientIdempotencyKey: row.clientIdempotencyKey,
    flatId: row.flatId,
    wing: row.flat.wing,
    flatNumber: row.flat.flatNumber,
    loggedByGuardId: row.loggedByGuardId,
    decidedByResidentId: row.decidedByResidentId,
    entryType: row.entryType as GateEntryType,
    status: row.status as GateEntryStatus,
    visitorName: row.visitorName,
    deliveryPartner: (row.deliveryPartner as DeliveryPartner | null) ?? null,
    vehicleNumber: row.vehicleNumber,
    note: row.note,
    photoObjectKey: row.photoObjectKey,
    isOfflineCaptured: row.isOfflineCaptured,
    clientCapturedAt: row.clientCapturedAt,
    decidedAt: row.decidedAt,
    createdAt: row.createdAt,
  };
}
