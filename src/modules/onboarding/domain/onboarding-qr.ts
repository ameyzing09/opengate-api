export type SocietyQrInput = {
  publicBaseUrl: string;
  societyCode: string;
  societyName: string;
};

export type FlatCodeQrInput = {
  publicBaseUrl: string;
  societyCode: string;
  wing: string;
  flatNumber: string;
  rawCode: string;
};

export type GuardQrInput = {
  publicBaseUrl: string;
  societyCode: string;
  rawToken: string;
};

export type DecodedOnboardingQr =
  | { kind: 'SOCIETY'; u: string; c: string; n: string }
  | { kind: 'ACTIVATE'; u: string; c: string; f: string; k: string }
  | { kind: 'FAMILY'; u: string; c: string; f: string; k: string }
  | { kind: 'GUARD'; u: string; c: string; t: string };

const PREFIX = {
  SOCIETY: 'OPENGATE:SOCIETY:v1:',
  ACTIVATE: 'OPENGATE:ACTIVATE:v1:',
  FAMILY: 'OPENGATE:FAMILY:v1:',
  GUARD: 'OPENGATE:GUARD:v1:',
} as const;

function encodePayload(value: Record<string, string>): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decodePayload(raw: string): Record<string, unknown> {
  const json = Buffer.from(raw, 'base64url').toString('utf8');
  const parsed: unknown = JSON.parse(json);
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid onboarding QR payload');
  }
  return parsed as Record<string, unknown>;
}

function requireString(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error('Invalid onboarding QR payload');
  }
  return value;
}

export function encodeSocietyQr(input: SocietyQrInput): string {
  return `${PREFIX.SOCIETY}${encodePayload({
    u: input.publicBaseUrl,
    c: input.societyCode,
    n: input.societyName,
  })}`;
}

export function encodeActivateQr(input: FlatCodeQrInput): string {
  return `${PREFIX.ACTIVATE}${encodePayload({
    u: input.publicBaseUrl,
    c: input.societyCode,
    f: `${input.wing}-${input.flatNumber}`,
    k: input.rawCode,
  })}`;
}

export function encodeFamilyQr(input: FlatCodeQrInput): string {
  return `${PREFIX.FAMILY}${encodePayload({
    u: input.publicBaseUrl,
    c: input.societyCode,
    f: `${input.wing}-${input.flatNumber}`,
    k: input.rawCode,
  })}`;
}

export function encodeGuardQr(input: GuardQrInput): string {
  return `${PREFIX.GUARD}${encodePayload({
    u: input.publicBaseUrl,
    c: input.societyCode,
    t: input.rawToken,
  })}`;
}

export function decodeOnboardingQr(payload: string): DecodedOnboardingQr {
  if (payload.startsWith(PREFIX.SOCIETY)) {
    const row = decodePayload(payload.slice(PREFIX.SOCIETY.length));
    return {
      kind: 'SOCIETY',
      u: requireString(row, 'u'),
      c: requireString(row, 'c'),
      n: requireString(row, 'n'),
    };
  }
  if (payload.startsWith(PREFIX.ACTIVATE) || payload.startsWith(PREFIX.FAMILY)) {
    const kind = payload.startsWith(PREFIX.ACTIVATE) ? 'ACTIVATE' : 'FAMILY';
    const prefix = kind === 'ACTIVATE' ? PREFIX.ACTIVATE : PREFIX.FAMILY;
    const row = decodePayload(payload.slice(prefix.length));
    return {
      kind,
      u: requireString(row, 'u'),
      c: requireString(row, 'c'),
      f: requireString(row, 'f'),
      k: requireString(row, 'k'),
    };
  }
  if (payload.startsWith(PREFIX.GUARD)) {
    const row = decodePayload(payload.slice(PREFIX.GUARD.length));
    return {
      kind: 'GUARD',
      u: requireString(row, 'u'),
      c: requireString(row, 'c'),
      t: requireString(row, 't'),
    };
  }
  throw new Error('Unknown onboarding QR prefix');
}
