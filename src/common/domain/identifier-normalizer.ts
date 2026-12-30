const INDIAN_MOBILE = /^[6-9]\d{9}$/;
const E164 = /^\+[1-9]\d{7,14}$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizePhone(raw: string): string {
  const stripped = raw.replace(/[\s-]/g, '');
  const candidate = INDIAN_MOBILE.test(stripped) ? `+91${stripped}` : stripped;
  if (!E164.test(candidate)) {
    throw new Error('Invalid phone');
  }
  return candidate;
}

export function tryNormalizePhone(raw: string): string | null {
  try {
    return normalizePhone(raw);
  } catch {
    return null;
  }
}
