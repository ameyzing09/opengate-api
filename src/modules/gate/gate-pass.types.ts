export enum GuestPassStatus {
  UPCOMING = 'UPCOMING',
  ACTIVE = 'ACTIVE',
  USED = 'USED',
  REVOKED = 'REVOKED',
  EXPIRED = 'EXPIRED',
}

export type GuestPassDomain = {
  id: string;
  flatId: string;
  createdByUserId: string;
  guestName: string;
  otpCode: string;
  validFrom: Date;
  validUntil: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
};

export type CreateGuestPassInput = {
  flatId: string;
  createdByUserId: string;
  guestName: string;
  otpCode: string;
  validFrom: Date;
  validUntil: Date;
};

export type GuestPassDto = {
  id: string;
  guestName: string;
  status: GuestPassStatus;
  validFrom: string;
  validUntil: string;
  createdAt: string;
  usedAt?: string;
  revokedAt?: string;
  /** Only projected for the owning flat's residents. */
  otpCode?: string;
  /** Deterministic QR payload: OPENGATE:PASS:<flatId>:<otpCode>. */
  qrPayload?: string;
};
