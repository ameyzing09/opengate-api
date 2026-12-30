import { randomBytes, randomInt } from 'node:crypto';
import { hashToken } from '../../../common/auth/token-hash.util.js';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function generateCrockfordCode(length = 8): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CROCKFORD[(bytes[i] ?? 0) % CROCKFORD.length];
  }
  return out;
}

export function normalizeCrockfordCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');
}

export function hashOnboardingSecret(raw: string): string {
  return hashToken(raw);
}

export function generateGuardToken(): string {
  return randomBytes(24).toString('base64url');
}

export function generateGuardPin(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}
