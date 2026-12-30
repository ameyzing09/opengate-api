import { ConflictException } from '@nestjs/common';

export type FlatInviteState = {
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
};

export type FamilyInviteState = {
  expiresAt: Date;
  revokedAt: Date | null;
  usesCount: number;
  maxUses: number;
};

export function clampFamilyMaxUses(value: number | undefined): number {
  if (value === undefined) {
    return 4;
  }
  return Math.min(6, Math.max(1, Math.trunc(value)));
}

export function assertFlatInviteUsable(
  invite: FlatInviteState,
  now: Date,
): void {
  if (invite.usedAt) {
    throw new ConflictException({
      code: 'INVITE_USED',
      message: 'Activation invite has already been used',
    });
  }
  if (invite.revokedAt) {
    throw new ConflictException({
      code: 'INVITE_REVOKED',
      message: 'Activation invite has been revoked',
    });
  }
  if (invite.expiresAt.getTime() <= now.getTime()) {
    throw new ConflictException({
      code: 'INVITE_EXPIRED',
      message: 'Activation invite has expired',
    });
  }
}

export function assertFamilyInviteUsable(
  invite: FamilyInviteState,
  now: Date,
): void {
  if (invite.revokedAt) {
    throw new ConflictException({
      code: 'INVITE_REVOKED',
      message: 'Family invite has been revoked',
    });
  }
  if (invite.expiresAt.getTime() <= now.getTime()) {
    throw new ConflictException({
      code: 'INVITE_EXPIRED',
      message: 'Family invite has expired',
    });
  }
  if (invite.usesCount >= invite.maxUses) {
    throw new ConflictException({
      code: 'INVITE_EXHAUSTED',
      message: 'Family invite has no remaining uses',
    });
  }
}
