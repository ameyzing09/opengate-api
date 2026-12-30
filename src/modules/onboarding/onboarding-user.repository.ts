import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Role } from '../../common/enums/role.enum.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { OnboardingDb } from './onboarding-db.js';
import type { CreatedUserRecord } from './onboarding.types.js';

@Injectable()
export class OnboardingUserRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async findByPhoneOrEmail(
    phone: string | null,
    email: string | null,
    client: OnboardingDb = this.prisma,
  ): Promise<{ id: string } | null> {
    const or: Prisma.UserWhereInput[] = [];
    if (phone) {
      or.push({ phone });
    }
    if (email) {
      or.push({ email });
    }
    if (or.length === 0) {
      return null;
    }
    return client.user.findFirst({ where: { OR: or }, select: { id: true } });
  }

  async create(
    input: {
      displayName: string;
      phone: string | null;
      email: string | null;
      passwordHash: string;
      role: Role;
      flatId: string | null;
    },
    client: OnboardingDb = this.prisma,
  ): Promise<CreatedUserRecord> {
    const row = await client.user.create({
      data: {
        displayName: input.displayName,
        phone: input.phone,
        email: input.email,
        passwordHash: input.passwordHash,
        role: input.role,
        flatId: input.flatId,
      },
    });
    return {
      id: row.id,
      email: row.email,
      displayName: row.displayName,
      passwordHash: row.passwordHash,
      role: row.role as Role,
      flatId: row.flatId,
      preferredLocale: row.preferredLocale,
    };
  }

  async findGuard(id: string): Promise<{
    id: string;
    displayName: string;
    phone: string | null;
    email: string | null;
    role: Role;
  } | null> {
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        displayName: true,
        phone: true,
        email: true,
        role: true,
      },
    });
    return row ? { ...row, role: row.role as Role } : null;
  }

  async countActiveGuards(): Promise<number> {
    return this.prisma.user.count({ where: { role: Role.GUARD } });
  }
}
