import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { mapPrismaError } from './map-prisma-error.js';

function p2003(field: string): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('fk', {
    code: 'P2003',
    clientVersion: 'test',
    meta: field.endsWith('_fkey') ? { constraint: field } : { field_name: field },
  });
}

describe('mapPrismaError', () => {
  it('maps a flat FK violation to 400 INVALID_FLAT', () => {
    const mapped = mapPrismaError(p2003('gate_entries_flat_id_fkey'));
    expect(mapped?.getStatus()).toBe(400);
    expect(mapped?.getResponse()).toMatchObject({ code: 'INVALID_FLAT' });
  });

  it('maps other FK violations to INVALID_REFERENCE', () => {
    expect(mapPrismaError(p2003('staff_id'))?.getResponse()).toMatchObject({
      code: 'INVALID_REFERENCE',
    });
  });

  it('ignores unrelated errors', () => {
    expect(mapPrismaError(new Error('boom'))).toBeNull();
  });

  it('maps PostgreSQL exclusion_violation 23P01 to 409 BOOKING_SLOT_CONFLICT', () => {
    const mapped = mapPrismaError(
      new Error(
        'conflicting key value violates exclusion constraint "amenity_bookings_no_overlap_excl" 23P01',
      ),
    );
    expect(mapped?.getStatus()).toBe(409);
    expect(mapped?.getResponse()).toMatchObject({
      code: 'BOOKING_SLOT_CONFLICT',
      message: 'Selected time slot overlaps with an existing booking',
    });
  });
});
