export const SOCIETY_CONFIG_ID = 'default';
export const BOOTSTRAP_LOCK_KEY = 804_020_80;
export const FLAT_INVITE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const FAMILY_INVITE_TTL_MS = 24 * 60 * 60 * 1000;
export const GUARD_TOKEN_TTL_MS = 10 * 60 * 1000;
export const DEFAULT_MIN_MOBILE_VERSION = '0.8.0';
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const RATE_LIMIT_MAX = 8;

export function minMobileVersion(): string {
  const raw = process.env.MIN_MOBILE_VERSION?.trim();
  return raw && raw.length > 0 ? raw : DEFAULT_MIN_MOBILE_VERSION;
}
