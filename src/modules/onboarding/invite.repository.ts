import { Injectable } from '@nestjs/common';
import type { InviteResidentType } from '../../common/enums/onboarding.enum.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { OnboardingDb } from './onboarding-db.js';
import type {
  FamilyInviteDomain,
  FamilyInviteRecord,
  FlatInviteRecord,
} from './onboarding.types.js';

@Injectable()
export class InviteRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async createFlatInvite(
    input: {
      flatId: string;
      targetName: string;
      targetPhone: string | null;
      targetEmail: string | null;
      residentType: InviteResidentType;
      codeHash: string;
      expiresAt: Date;
      createdByUserId: string;
    },
    client: OnboardingDb = this.prisma,
  ): Promise<void> {
    await client.flatActivationInvite.create({ data: input });
  }

  async findFlatInvite(
    flatId: string,
    codeHash: string,
    client: OnboardingDb,
  ): Promise<FlatInviteRecord | null> {
    const row = await client.flatActivationInvite.findFirst({
      where: { flatId, codeHash },
    });
    return row
      ? {
          id: row.id,
          flatId: row.flatId,
          codeHash: row.codeHash,
          expiresAt: row.expiresAt,
          usedAt: row.usedAt,
          revokedAt: row.revokedAt,
          residentType: row.residentType as InviteResidentType,
        }
      : null;
  }

  async markFlatInviteUsed(
    id: string,
    usedByUserId: string,
    client: OnboardingDb,
  ): Promise<boolean> {
    const result = await client.flatActivationInvite.updateMany({
      where: { id, usedAt: null, revokedAt: null },
      data: { usedAt: new Date(), usedByUserId },
    });
    return result.count === 1;
  }

  async createFamilyInvite(input: {
    flatId: string;
    createdByUserId: string;
    codeHash: string;
    maxUses: number;
    expiresAt: Date;
  }): Promise<FamilyInviteDomain> {
    const row = await this.prisma.familyJoinInvite.create({ data: input });
    return toFamily(row);
  }

  async findFamilyInvite(
    flatId: string,
    codeHash: string,
    client: OnboardingDb,
  ): Promise<FamilyInviteRecord | null> {
    const row = await client.familyJoinInvite.findFirst({
      where: { flatId, codeHash },
    });
    return row ? { ...toFamily(row), codeHash: row.codeHash } : null;
  }

  async incrementFamilyUse(id: string, client: OnboardingDb): Promise<boolean> {
    const result = await client.$executeRaw`
      UPDATE family_join_invites
      SET uses_count = uses_count + 1
      WHERE id = ${id}::uuid
        AND revoked_at IS NULL
        AND expires_at > NOW()
        AND uses_count < max_uses
    `;
    return result === 1;
  }

  async listFamilyInvites(flatId: string): Promise<FamilyInviteDomain[]> {
    const rows = await this.prisma.familyJoinInvite.findMany({
      where: { flatId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toFamily);
  }

  async findFamilyById(id: string): Promise<(FamilyInviteDomain & { flatId: string }) | null> {
    const row = await this.prisma.familyJoinInvite.findUnique({ where: { id } });
    return row ? toFamily(row) : null;
  }

  async revokeFamily(id: string): Promise<void> {
    await this.prisma.familyJoinInvite.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }
}

function toFamily(row: {
  id: string;
  flatId: string;
  maxUses: number;
  usesCount: number;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}): FamilyInviteDomain {
  return {
    id: row.id,
    flatId: row.flatId,
    maxUses: row.maxUses,
    usesCount: row.usesCount,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}
