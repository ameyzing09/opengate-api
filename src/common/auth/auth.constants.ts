export const REFRESH_COOKIE_NAME = 'opengate_refresh';
export const ACCESS_TOKEN_TTL_SEC = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const JWT_ACCESS_PAYLOAD_KEY = 'sub';

const DEV_JWT_SECRET = 'dev-insecure-change-me';

export function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && (!secret || secret === DEV_JWT_SECRET)) {
    throw new Error('JWT_SECRET must be set to a strong value in production');
  }
  return secret ?? DEV_JWT_SECRET;
}