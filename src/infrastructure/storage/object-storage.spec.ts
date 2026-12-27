import { describe, expect, it } from 'vitest';
import { InMemoryObjectStorage } from './in-memory-object-storage.js';
import { createObjectStorage } from './storage.module.js';
import { readMinioConfig } from './minio-object-storage.js';

describe('object storage', () => {
  it('round-trips bytes in memory and returns null for missing keys', async () => {
    const storage = createObjectStorage({ STORAGE_DRIVER: 'memory' });
    expect(storage).toBeInstanceOf(InMemoryObjectStorage);
    await storage.putObject('kyc-vault', 'k', Buffer.from('x'), 'application/pdf');
    expect((await storage.getObject('kyc-vault', 'k'))?.contentType).toBe(
      'application/pdf',
    );
    expect(await storage.getObject('kyc-vault', 'missing')).toBeNull();
  });

  it('requires MinIO credentials from env and exposes no URL API', () => {
    expect(() => readMinioConfig({})).toThrow('MINIO_ENDPOINT');
    const config = readMinioConfig({
      MINIO_ENDPOINT: 'minio',
      MINIO_ACCESS_KEY: 'a',
      MINIO_SECRET_KEY: 's',
      MINIO_USE_SSL: 'true',
    });
    expect(config).toMatchObject({ port: 9000, useSSL: true });
    expect('getSignedUrl' in new InMemoryObjectStorage()).toBe(false);
  });
});
