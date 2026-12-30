import { Injectable } from '@nestjs/common';
import { DevicePlatform, Role as PrismaRole } from '@prisma/client';
import { Role } from '../../common/enums/role.enum.js';
import { BaseRepository } from '../../infrastructure/database/base.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type {
  ActiveDeviceRecord,
  UserDeviceDomain,
} from './notifications.types.js';

@Injectable()
export class NotificationsRepository extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async upsertDevice(input: {
    userId: string;
    platform: DevicePlatform;
    pushToken: string;
    deviceLabel?: string;
    appRole: Role;
  }): Promise<UserDeviceDomain> {
    const now = new Date();
    const row = await this.prisma.userDevice.upsert({
      where: { pushToken: input.pushToken },
      create: {
        userId: input.userId,
        platform: input.platform,
        pushToken: input.pushToken,
        deviceLabel: input.deviceLabel ?? null,
        appRole: input.appRole,
        lastSeenAt: now,
        revokedAt: null,
      },
      update: {
        userId: input.userId,
        platform: input.platform,
        deviceLabel: input.deviceLabel ?? null,
        appRole: input.appRole,
        lastSeenAt: now,
        revokedAt: null,
      },
    });
    return this.toDomain(row);
  }

  async revokeOwnDevice(userId: string, pushToken: string): Promise<void> {
    await this.prisma.userDevice.updateMany({
      where: { userId, pushToken, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeByToken(pushToken: string): Promise<void> {
    await this.prisma.userDevice.updateMany({
      where: { pushToken, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async listActiveByUserIds(
    userIds: string[],
    excludeUserId?: string,
  ): Promise<ActiveDeviceRecord[]> {
    if (userIds.length === 0) {
      return [];
    }
    const rows = await this.prisma.userDevice.findMany({
      where: {
        userId: { in: userIds },
        revokedAt: null,
        ...(excludeUserId ? { NOT: { userId: excludeUserId } } : {}),
      },
      select: { pushToken: true, platform: true },
    });
    return rows;
  }

  async listUserIdsByFlat(flatId: string): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: { flatId },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async listResidentAndCommitteeUserIds(): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        role: {
          in: [
            PrismaRole.RESIDENT,
            PrismaRole.CHAIRMAN,
            PrismaRole.SECRETARY,
            PrismaRole.TREASURER,
          ],
        },
      },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  private toDomain(row: {
    id: string;
    platform: DevicePlatform;
    deviceLabel: string | null;
    appRole: PrismaRole;
    lastSeenAt: Date;
    revokedAt: Date | null;
  }): UserDeviceDomain {
    return {
      id: row.id,
      platform: row.platform,
      deviceLabel: row.deviceLabel,
      appRole: row.appRole as Role,
      lastSeenAt: row.lastSeenAt,
      revokedAt: row.revokedAt,
    };
  }
}
