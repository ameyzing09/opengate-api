import { describe, expect, it } from 'vitest';
import {
  normalizeEmail,
  normalizePhone,
  tryNormalizePhone,
} from './identifier-normalizer.js';

describe('identifier-normalizer', () => {
  it('trims and lowercases email', () => {
    expect(normalizeEmail('  Guard@OpenGate.Local ')).toBe(
      'guard@opengate.local',
    );
  });

  it('converts a bare 10-digit Indian mobile to E.164', () => {
    expect(normalizePhone('9876543210')).toBe('+919876543210');
    expect(normalizePhone('98765 43210')).toBe('+919876543210');
    expect(normalizePhone('98765-43210')).toBe('+919876543210');
  });

  it('accepts already-normalized E.164 numbers', () => {
    expect(normalizePhone('+919876543210')).toBe('+919876543210');
    expect(normalizePhone('+14155552671')).toBe('+14155552671');
  });

  it('rejects invalid phones and returns null from tryNormalizePhone', () => {
    expect(() => normalizePhone('12345')).toThrow(/Invalid phone/);
    expect(() => normalizePhone('5876543210')).toThrow(/Invalid phone/);
    expect(tryNormalizePhone('guard@opengate.local')).toBeNull();
    expect(tryNormalizePhone('9876543210')).toBe('+919876543210');
  });
});
