const ALLOWED_KEYS = ['type', 'entryId', 'category', 'societyCode'] as const;
const FORBIDDEN_KEYS = [
  'visitorName',
  'phone',
  'email',
  'photoObjectKey',
  'note',
] as const;

export type PushAllowlistPayload = {
  type: string;
  entryId?: string;
  category?: string;
  societyCode?: string;
};

export function serializePushPayload(
  input: Record<string, unknown>,
): Record<string, string> {
  for (const key of Object.keys(input)) {
    if ((FORBIDDEN_KEYS as readonly string[]).includes(key)) {
      throw new Error('Push payload contains forbidden PII field');
    }
  }
  const out: Record<string, string> = {};
  for (const key of ALLOWED_KEYS) {
    const value = input[key];
    if (typeof value === 'string' && value.length > 0) {
      out[key] = value;
    }
  }
  if (!out.type) {
    throw new Error('Push payload requires type');
  }
  return out;
}

export function societyCode(): string {
  const raw = process.env.SOCIETY_CODE?.trim();
  return raw && raw.length > 0 ? raw : 'opengate';
}
