import { Role } from '../../common/enums/role.enum.js';

export type AuthUserRecord = {
  id: string;
  email: string | null;
  displayName: string;
  passwordHash: string;
  role: Role;
  flatId: string | null;
  preferredLocale: string;
};

export type MeResponseDto = {
  id: string;
  displayName: string;
  role: Role;
  flatId: string | null;
  preferredLocale: string;
};

export type LoginResponseDto = {
  accessToken: string;
  expiresIn: number;
  refreshToken?: string;
};
