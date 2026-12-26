import type { AuditMetadata } from '../audit-logs.types.js';

export const REDACTED = '[REDACTED]';
const MAX_DEPTH = 6;

const SENSITIVE_KEY =
  /phone|mobile|email|password|passwd|token|secret|kyc|aadhaar|aadhar|otp|authorization|cookie|hash/i;
const EMAIL_VALUE = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const PHONE_VALUE = /\+?\d[\d\s-]{8,}\d/g;

function redactString(value: string): string {
  return value.replace(EMAIL_VALUE, REDACTED).replace(PHONE_VALUE, REDACTED);
}

function redactValue(value: unknown, depth: number): unknown {
  if (typeof value === 'string') {
    return redactString(value);
  }
  if (depth >= MAX_DEPTH) {
    return value !== null && typeof value === 'object' ? REDACTED : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }
  if (value !== null && typeof value === 'object') {
    return redactRecord(value as Record<string, unknown>, depth + 1);
  }
  return value;
}

function redactRecord(
  record: Record<string, unknown>,
  depth: number,
): AuditMetadata {
  const out: AuditMetadata = {};
  for (const [key, value] of Object.entries(record)) {
    out[key] = SENSITIVE_KEY.test(key) ? REDACTED : redactValue(value, depth);
  }
  return out;
}

/** Defence in depth: audit writers redact, the viewer re-checks. */
export function redactMetadata(
  metadata: AuditMetadata | null,
): AuditMetadata | null {
  return metadata ? redactRecord(metadata, 0) : null;
}
