const FORBIDDEN_KEY = /^(phone|mobile|email|password_?hash|kyc_?path)$/i;

export type PiiSentinels = {
  phones: string[];
  emails: string[];
  passwordHashes: string[];
  kycPaths: string[];
};

export function collectStringLeaves(
  value: unknown,
  path = '',
): { path: string; value: string }[] {
  if (value === null || value === undefined) {
    return [];
  }
  if (typeof value === 'string') {
    return [{ path, value }];
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      collectStringLeaves(item, `${path}[${index}]`),
    );
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.entries(record).flatMap(([key, child]) => {
      const childPath = path ? `${path}.${key}` : key;
      const keyHits: { path: string; value: string }[] = [];
      if (FORBIDDEN_KEY.test(key)) {
        keyHits.push({ path: childPath, value: `[forbidden-key:${key}]` });
      }
      return [...keyHits, ...collectStringLeaves(child, childPath)];
    });
  }
  return [];
}

export function assertNoPiiInPayload(
  label: string,
  body: unknown,
  sentinels: PiiSentinels,
): void {
  const leaves = collectStringLeaves(body);
  for (const leaf of leaves) {
    if (leaf.value.startsWith('[forbidden-key:')) {
      throw new Error(`${label}: sensitive key at ${leaf.path}`);
    }
    for (const phone of sentinels.phones) {
      if (phone && leaf.value.includes(phone)) {
        throw new Error(`${label}: leaked phone at ${leaf.path}`);
      }
    }
    for (const email of sentinels.emails) {
      if (email && leaf.value.toLowerCase().includes(email.toLowerCase())) {
        throw new Error(`${label}: leaked email at ${leaf.path}`);
      }
    }
    for (const hash of sentinels.passwordHashes) {
      if (hash && leaf.value.includes(hash)) {
        throw new Error(`${label}: leaked password hash at ${leaf.path}`);
      }
    }
    for (const kyc of sentinels.kycPaths) {
      if (kyc && leaf.value.includes(kyc)) {
        throw new Error(`${label}: leaked KYC path at ${leaf.path}`);
      }
    }
  }
}