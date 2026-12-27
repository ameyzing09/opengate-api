import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { MAX_KYC_BYTES, validateKycUpload } from './kyc-upload.validator.js';
import { assertKycVaultKey, isValidKycVaultKey } from './kyc-vault-key.js';

const PDF = Buffer.from('%PDF-1.4');
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

describe('validateKycUpload', () => {
  it('accepts PDF and JPEG magic bytes', () => {
    expect(validateKycUpload(PDF).contentType).toBe('application/pdf');
    expect(validateKycUpload(JPEG).extension).toBe('jpg');
  });

  it('rejects spoofed types and oversize files', () => {
    expect(() => validateKycUpload(Buffer.from('not-a-file'))).toThrow(
      BadRequestException,
    );
    expect(() => validateKycUpload(Buffer.alloc(MAX_KYC_BYTES + 1))).toThrow(
      PayloadTooLargeException,
    );
  });
});

describe('kyc vault keys', () => {
  const flat = '11111111-1111-4111-8111-111111111111';
  const ok = `kyc-vault/${flat}/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf`;

  it('accepts a well-formed key and rejects traversal or foreign buckets', () => {
    expect(isValidKycVaultKey(ok)).toBe(true);
    expect(() => assertKycVaultKey('../kyc-vault/x.pdf')).toThrow(
      BadRequestException,
    );
    expect(() => assertKycVaultKey('helpdesk-photos/x.pdf')).toThrow(
      BadRequestException,
    );
  });
});
