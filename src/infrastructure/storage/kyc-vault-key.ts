import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';

export const KYC_VAULT_BUCKET = 'kyc-vault';

const UUID =
  '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

export const KYC_VAULT_KEY_PATTERN = new RegExp(
  `^kyc-vault/${UUID}/${UUID}\\.(pdf|jpg|png|webp)$`,
);

export function buildKycVaultKey(flatId: string, extension: string): string {
  return `${KYC_VAULT_BUCKET}/${flatId}/${randomUUID()}.${extension}`;
}

export function assertKycVaultKey(key: string, flatId?: string): void {
  if (key.includes('..') || key.includes('\\') || key.includes('\0')) {
    throw new BadRequestException({
      code: 'INVALID_STORAGE_KEY',
      message: 'Storage key is not a kyc-vault object',
    });
  }
  if (!KYC_VAULT_KEY_PATTERN.test(key)) {
    throw new BadRequestException({
      code: 'INVALID_STORAGE_KEY',
      message: 'Storage key is not a kyc-vault object',
    });
  }
  if (flatId && !key.startsWith(`${KYC_VAULT_BUCKET}/${flatId}/`)) {
    throw new BadRequestException({
      code: 'INVALID_STORAGE_KEY',
      message: 'Storage key does not belong to this flat',
    });
  }
}

export function isValidKycVaultKey(key: string): boolean {
  return KYC_VAULT_KEY_PATTERN.test(key);
}
