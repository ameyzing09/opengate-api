import { Injectable } from '@nestjs/common';
import type {
  RegistrationRequestStatus,
  RegistrationResidentType,
} from '../../common/enums/onboarding.enum.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { OnboardingDb } from './onboarding-db.js';
import type { RegistrationRequestDomain } from './onboarding.types.js';

const WITH_FLAT = { flat: true } as const;

@Injectable()
export class RegistrationRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async create(input: {
    flatId: string;
    displayName: string;
    phone: string | null;
    email: string | null;
    passwordHash: string;
    residentType: RegistrationResidentType;
  }): Promise<{ id: string }> {
    return this.prisma.residentRegistrationRequest.create({
      data: { ...input, status: 'PENDING' },
      select: { id: true },
    });
  }

  async list(
    status?: RegistrationRequestStatus,
  ): Promise<RegistrationRequestDomain[]> {
    const rows = await this.prisma.residentRegistrationRequest.findMany({
      where: status ? { status } : {},
      include: WITH_FLAT,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toDomain);
  }

  async findById(
    id: string,
    client: OnboardingDb = this.prisma,
  ): Promise<RegistrationRequestDomain | null> {
    const row = await client.residentRegistrationRequest.findUnique({
      where: { id },
      include: WITH_FLAT,
    });
    return row ? toDomain(row) : null;
  }

  async markReviewed(
    id: string,
    input: {
      status: RegistrationRequestStatus;
      reviewedByUserId: string;
      rejectionReason: string | null;
    },
    client: OnboardingDb,
  ): Promise<void> {
    await client.residentRegistrationRequest.update({
      where: { id },
      data: {
        status: input.status,
        reviewedByUserId: input.reviewedByUserId,
        reviewedAt: new Date(),
        rejectionReason: input.rejectionReason,
      },
    });
  }

  async countPending(): Promise<number> {
    return this.prisma.residentRegistrationRequest.count({
      where: { status: 'PENDING' },
    });
  }

  async ensureMember(
    flatId: string,
    fullName: string,
    phone: string | null,
    relation: 'OWNER' | 'TENANT' | 'OTHER',
    client: OnboardingDb,
  ): Promise<void> {
    const existing = await client.flatMember.findFirst({
      where: { flatId, fullName },
      select: { id: true },
    });
    if (existing) {
      return;
    }
    await client.flatMember.create({
      data: {
        flatId,
        fullName,
        phone,
        relation,
        isPrimaryContact: relation !== 'OTHER',
      },
    });
  }
}

function toDomain(row: {
  id: string;
  flatId: string;
  displayName: string;
  phone: string | null;
  email: string | null;
  passwordHash: string;
  residentType: string;
  status: string;
  rejectionReason: string | null;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  flat: { wing: string; flatNumber: string };
}): RegistrationRequestDomain {
  return {
    id: row.id,
    flatId: row.flatId,
    wing: row.flat.wing,
    flatNumber: row.flat.flatNumber,
    displayName: row.displayName,
    phone: row.phone,
    email: row.email,
    passwordHash: row.passwordHash,
    residentType: row.residentType as RegistrationResidentType,
    status: row.status as RegistrationRequestStatus,
    rejectionReason: row.rejectionReason,
    reviewedByUserId: row.reviewedByUserId,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
  };
}
