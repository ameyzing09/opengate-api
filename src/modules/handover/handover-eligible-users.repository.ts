import { Injectable } from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { EligibleUserDomain } from './handover.types.js';

const ELIGIBLE_ROLES = [
  Role.CHAIRMAN,
  Role.SECRETARY,
  Role.TREASURER,
  Role.RESIDENT,
] as const;

@Injectable()
export class HandoverEligibleUsersRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async listEligible(): Promise<EligibleUserDomain[]> {
    const rows = await this.prisma.user.findMany({
      where: { role: { in: [...ELIGIBLE_ROLES] } },
      select: {
        id: true,
        displayName: true,
        role: true,
        flat: { select: { wing: true, flatNumber: true } },
      },
    });
    return rows.map(toEligibleUser);
  }
}

function toEligibleUser(row: {
  id: string;
  displayName: string;
  role: string;
  flat: { wing: string; flatNumber: string } | null;
}): EligibleUserDomain {
  return {
    id: row.id,
    displayName: row.displayName,
    role: row.role as Role,
    wing: row.flat?.wing ?? null,
    flatNumber: row.flat?.flatNumber ?? null,
  };
}
