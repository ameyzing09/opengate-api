export const Permission = {
  USER_READ: 'user:read',
  USER_WRITE: 'user:write',
  FLAT_READ: 'flat:read',
  FLAT_WRITE: 'flat:write',
  KYC_READ: 'kyc:read',
  KYC_WRITE: 'kyc:write',
  FINANCE_READ: 'finance:read',
  FINANCE_WRITE: 'finance:write',
  AUDIT_READ: 'audit:read',
  COMMITTEE_MANAGE: 'committee:manage',
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];