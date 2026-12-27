import type { PrismaClient } from '@prisma/client';
import {
  AmenityBookingStatus,
  HelpdeskCategory,
  HelpdeskPriority,
  HelpdeskStatus,
} from '@prisma/client';

const CLUBHOUSE_ID = '5eed0006-0000-4000-8000-000000000001';
const COURT_ID = '5eed0006-0000-4000-8000-000000000002';
const TICKET_ID = '5eed0007-0000-4000-8000-000000000001';
const BOOKING_ID = '5eed0008-0000-4000-8000-000000000001';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Clubhouse seed slot: 10:00–12:00 IST, two calendar days from `now`. */
export function seedClubhouseWindow(now = new Date()): {
  startsAt: Date;
  endsAt: Date;
} {
  const twoDaysAheadIst = new Date(
    now.getTime() + IST_OFFSET_MS + 2 * 24 * 60 * 60 * 1000,
  );
  const day = twoDaysAheadIst.toISOString().slice(0, 10);
  return {
    startsAt: new Date(`${day}T10:00:00.000+05:30`),
    endsAt: new Date(`${day}T12:00:00.000+05:30`),
  };
}

export async function seedHelpdeskAndAmenities(
  prisma: PrismaClient,
  flatByLabel: Map<string, string>,
): Promise<void> {
  const b304 = flatByLabel.get('B-304');
  const a101 = flatByLabel.get('A-101');
  if (!b304 || !a101) {
    throw new Error('Seed flats B-304 / A-101 missing');
  }
  const residentB = await prisma.user.findUniqueOrThrow({
    where: { email: 'resident@opengate.local' },
  });
  const residentA = await prisma.user.findUniqueOrThrow({
    where: { email: 'resident-a101@opengate.local' },
  });

  await prisma.amenity.upsert({
    where: { id: CLUBHOUSE_ID },
    create: {
      id: CLUBHOUSE_ID,
      name: 'Clubhouse Hall',
      description: 'Indoor hall for society events',
      location: 'Podium level',
      openMinute: 360,
      closeMinute: 1320,
    },
    update: {},
  });
  await prisma.amenity.upsert({
    where: { id: COURT_ID },
    create: {
      id: COURT_ID,
      name: 'Badminton Court',
      description: 'Outdoor court',
      location: 'East garden',
      openMinute: 360,
      closeMinute: 1320,
    },
    update: {},
  });

  await prisma.helpdeskTicket.upsert({
    where: { id: TICKET_ID },
    create: {
      id: TICKET_ID,
      ticketNumber: 'HD-2026-0001',
      flatId: b304,
      raisedByUserId: residentB.id,
      category: HelpdeskCategory.PLUMBING,
      priority: HelpdeskPriority.MEDIUM,
      status: HelpdeskStatus.OPEN,
      title: 'Kitchen tap leak',
      description: 'The kitchen mixer tap drips continuously.',
    },
    update: {},
  });

  const slot = seedClubhouseWindow();
  await prisma.amenityBooking.upsert({
    where: { id: BOOKING_ID },
    create: {
      id: BOOKING_ID,
      amenityId: CLUBHOUSE_ID,
      flatId: a101,
      bookedByUserId: residentA.id,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      purpose: 'Family gathering',
      status: AmenityBookingStatus.CONFIRMED,
    },
    update: {
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      status: AmenityBookingStatus.CONFIRMED,
    },
  });
}
