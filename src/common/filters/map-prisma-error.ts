import {
  BadRequestException,
  ConflictException,
  HttpException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isExclusionViolation } from './is-exclusion-violation.js';

/** Postgres reports the FK name as meta.constraint; other engines use meta.field_name. */
function fkTarget(meta: Record<string, unknown> | undefined): string {
  const raw = meta?.constraint ?? meta?.field_name;
  return typeof raw === 'string' ? raw : '';
}

function bookingConflict(): ConflictException {
  return new ConflictException({
    code: 'BOOKING_SLOT_CONFLICT',
    message: 'Selected time slot overlaps with an existing booking',
  });
}

/** Prisma FK violation (P2003) -> 400; exclusion_violation (23P01) -> 409. */
export function mapPrismaError(exception: unknown): HttpException | null {
  if (isExclusionViolation(exception)) {
    return bookingConflict();
  }
  if (
    exception instanceof Prisma.PrismaClientKnownRequestError &&
    exception.code === 'P2003'
  ) {
    const field = fkTarget(exception.meta);
    if (field.includes('flat')) {
      return new BadRequestException({
        code: 'INVALID_FLAT',
        message: 'Referenced flat does not exist',
      });
    }
    return new BadRequestException({
      code: 'INVALID_REFERENCE',
      message: 'Referenced record does not exist',
    });
  }
  return null;
}
