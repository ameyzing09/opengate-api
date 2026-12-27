import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  GOVERNANCE_DOCS_BUCKET,
  LEDGER_RECEIPTS_BUCKET,
  assertPrivateBucketKey,
  buildPrivateBucketKey,
} from './private-bucket-key.js';

describe('private bucket keys', () => {
  it('builds governance-docs/<uuid>.<ext> keys', () => {
    expect(buildPrivateBucketKey(GOVERNANCE_DOCS_BUCKET, 'pdf')).toMatch(
      /^governance-docs\/[0-9a-f-]{36}\.pdf$/,
    );
  });

  it('rejects traversal and foreign bucket keys with 400', () => {
    expect(() =>
      assertPrivateBucketKey('../governance-docs/x.pdf', GOVERNANCE_DOCS_BUCKET),
    ).toThrow(BadRequestException);
    expect(() =>
      assertPrivateBucketKey(
        'kyc-vault/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf',
        GOVERNANCE_DOCS_BUCKET,
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      assertPrivateBucketKey(
        'ledger-receipts/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf',
        GOVERNANCE_DOCS_BUCKET,
      ),
    ).toThrow(BadRequestException);
    const ok = `ledger-receipts/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.webp`;
    expect(() =>
      assertPrivateBucketKey(ok, LEDGER_RECEIPTS_BUCKET),
    ).not.toThrow();
  });
});
