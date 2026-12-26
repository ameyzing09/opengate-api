import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/** Postgres reports the FK name as meta.constraint; other engines use meta.field_name. */
function fkTarget(meta: Record<string, unknown> | undefined): string {
  const raw = meta?.constraint ?? meta?.field_name;
  return typeof raw === 'string' ? raw : '';
}

/** Prisma FK violation (P2003) -> consistent 400 with a stable code. */
export function mapPrismaError(exception: unknown): BadRequestException | null {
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
