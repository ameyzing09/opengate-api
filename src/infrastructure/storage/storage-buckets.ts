export const STORAGE_BUCKETS = [
  'gate-photos',
  'kyc-vault',
  'helpdesk-photos',
  'governance-docs',
  'ledger-receipts',
] as const;

export type StorageBucket = (typeof STORAGE_BUCKETS)[number];

export function isAllowedStorageBucket(bucket: string): bucket is StorageBucket {
  return (STORAGE_BUCKETS as readonly string[]).includes(bucket);
}
