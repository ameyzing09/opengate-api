import { Injectable } from '@nestjs/common';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { Role } from '../../common/enums/role.enum.js';
import {
  normalizeEmail,
  tryNormalizePhone,
} from '../../common/domain/identifier-normalizer.js';
import type { AuthUserRecord } from './auth.types.js';

@Injectable()
export class AuthRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async findByIdentifier(identifier: string): Promise<AuthUserRecord | null> {
    const email = normalizeEmail(identifier);
    const phone = tryNormalizePhone(identifier);
    const or: Array<{ email: string } | { phone: string }> = [{ email }];
    if (phone) {
      or.push({ phone });
      if (phone.startsWith('+91') && phone.length === 13) {
        or.push({ phone: phone.slice(3) });
      }
    }
    const row = await this.prisma.user.findFirst({ where: { OR: or } });
    return row ? this.toAuthUser(row) : null;
  }

  async findAuthUserById(id: string): Promise<AuthUserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? this.toAuthUser(row) : null;
  }

  async createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    deviceLabel?: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.refreshToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        deviceLabel: input.deviceLabel ?? null,
        expiresAt: input.expiresAt,
      },
    });
  }

  async findRefreshByHash(
    tokenHash: string,
  ): Promise<{
    id: string;
    userId: string;
    revokedAt: Date | null;
    expiresAt: Date;
  } | null> {
    return this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        revokedAt: true,
        expiresAt: true,
      },
    });
  }

  async revokeRefreshToken(id: string): Promise<void> {
    await this.prisma.refreshToken.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private toAuthUser(row: {
    id: string;
    email: string | null;
    displayName: string;
    passwordHash: string;
    role: string;
    flatId: string | null;
    preferredLocale: string;
  }): AuthUserRecord {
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
}
