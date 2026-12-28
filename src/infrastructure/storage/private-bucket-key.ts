import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';

const UUID =
  '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

export const GOVERNANCE_DOCS_BUCKET = 'governance-docs';
export const LEDGER_RECEIPTS_BUCKET = 'ledger-receipts';

export function bucketKeyPattern(bucket: string): RegExp {
  return new RegExp(`^${bucket}/${UUID}\\.(pdf|jpg|png|webp)$`);
}

export function buildPrivateBucketKey(
  bucket: string,
  extension: string,
): string {
  return `${bucket}/${randomUUID()}.${extension}`;
}

export function assertPrivateBucketKey(key: string, bucket: string): void {
  if (key.includes('..') || key.includes('\\') || key.includes('\0')) {
    throw new BadRequestException({
      code: 'INVALID_STORAGE_KEY',
      message: `Storage key is not a ${bucket} object`,
    });
  }
  if (!bucketKeyPattern(bucket).test(key)) {
    throw new BadRequestException({
      code: 'INVALID_STORAGE_KEY',
      message: `Storage key is not a ${bucket} object`,
    });
  }
}
