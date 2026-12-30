import { DevicePlatform } from '@prisma/client';
import { Role } from '../../common/enums/role.enum.js';

export type UserDeviceDomain = {
  id: string;
  platform: DevicePlatform;
  deviceLabel: string | null;
  appRole: Role;
  lastSeenAt: Date;
  revokedAt: Date | null;
};

export type UserDeviceDto = {
  id: string;
  platform: DevicePlatform;
  deviceLabel?: string;
  appRole: Role;
  lastSeenAt: string;
  revoked: boolean;
};

export type ActiveDeviceRecord = {
  pushToken: string;
  platform: DevicePlatform;
};
