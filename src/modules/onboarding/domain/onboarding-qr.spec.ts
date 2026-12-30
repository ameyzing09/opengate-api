import { describe, expect, it } from 'vitest';
import {
  decodeOnboardingQr,
  encodeActivateQr,
  encodeFamilyQr,
  encodeGuardQr,
  encodeSocietyQr,
} from './onboarding-qr.js';

const BASE = {
  publicBaseUrl: 'http://localhost:8080',
  societyCode: 'OPENGATE1',
};

describe('onboarding QR payloads', () => {
  it('encodes a society QR without PII fields', () => {
    const payload = encodeSocietyQr({
      ...BASE,
      societyName: 'OpenGate Demo Residency',
    });
    expect(payload.startsWith('OPENGATE:SOCIETY:v1:')).toBe(true);
    const decoded = decodeOnboardingQr(payload);
    expect(decoded).toEqual({
      kind: 'SOCIETY',
      u: BASE.publicBaseUrl,
      c: BASE.societyCode,
      n: 'OpenGate Demo Residency',
    });
    expect(JSON.stringify(decoded)).not.toMatch(/phone|email|password/i);
  });

  it('encodes activate and family QRs with wing-flat and raw code only', () => {
    const activate = encodeActivateQr({
      ...BASE,
      wing: 'B',
      flatNumber: '304',
      rawCode: 'A1B2C3D4',
    });
    const family = encodeFamilyQr({
      ...BASE,
      wing: 'B',
      flatNumber: '304',
      rawCode: 'Z9Y8X7W6',
    });
    expect(activate.startsWith('OPENGATE:ACTIVATE:v1:')).toBe(true);
    expect(family.startsWith('OPENGATE:FAMILY:v1:')).toBe(true);
    expect(decodeOnboardingQr(activate)).toMatchObject({
      kind: 'ACTIVATE',
      f: 'B-304',
      k: 'A1B2C3D4',
    });
    expect(decodeOnboardingQr(family)).toMatchObject({
      kind: 'FAMILY',
      f: 'B-304',
      k: 'Z9Y8X7W6',
    });
  });

  it('encodes a guard QR with the raw token and rejects unknown prefixes', () => {
    const payload = encodeGuardQr({ ...BASE, rawToken: 'tok_abc' });
    expect(payload.startsWith('OPENGATE:GUARD:v1:')).toBe(true);
    expect(decodeOnboardingQr(payload)).toMatchObject({
      kind: 'GUARD',
      t: 'tok_abc',
    });
    expect(() => decodeOnboardingQr('OPENGATE:HELP:xyz')).toThrow();
  });
});
