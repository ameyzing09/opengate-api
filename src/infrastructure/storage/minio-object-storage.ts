import { Client } from 'minio';
import type {
  IObjectStorage,
  StoredObject,
  StoredObjectRef,
} from '../../common/interfaces/object-storage.interface.js';
import { isAllowedStorageBucket } from './storage-buckets.js';

export type MinioConfig = {
  endPoint: string;
  port: number;
  useSSL: boolean;
  accessKey: string;
  secretKey: string;
};

export function readMinioConfig(env: NodeJS.ProcessEnv): MinioConfig {
  const required = (name: string): string => {
    const value = env[name];
    if (!value) {
      throw new Error(`${name} is required when STORAGE_DRIVER=minio`);
    }
    return value;
  };
  return {
    endPoint: required('MINIO_ENDPOINT'),
    port: Number(env.MINIO_PORT ?? 9000),
    useSSL: env.MINIO_USE_SSL === 'true',
    accessKey: required('MINIO_ACCESS_KEY'),
    secretKey: required('MINIO_SECRET_KEY'),
  };
}

/** MinIO-backed private storage. Never issues presigned or public URLs. */
export class MinioObjectStorage implements IObjectStorage {
  private readonly client: Client;

  constructor(config: MinioConfig) {
    this.client = new Client(config);
  }

  async putObject(
    bucket: string,
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<StoredObjectRef> {
    this.assertBucket(bucket);
    await this.client.putObject(bucket, key, body, body.length, {
      'Content-Type': contentType,
    });
    return { bucket, key };
  }

  async getObject(bucket: string, key: string): Promise<StoredObject | null> {
    this.assertBucket(bucket);
    try {
      const stat = await this.client.statObject(bucket, key);
      const stream = await this.client.getObject(bucket, key);
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(Buffer.from(chunk as Uint8Array));
      }
      const meta = stat.metaData as Record<string, string | undefined>;
      return {
        body: Buffer.concat(chunks),
        contentType: meta['content-type'] ?? 'application/octet-stream',
      };
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'NoSuchKey' || code === 'NotFound') {
        return null;
      }
      throw error;
    }
  }

  private assertBucket(bucket: string): void {
    if (!isAllowedStorageBucket(bucket)) {
      throw new Error(`Bucket ${bucket} is not in the storage allowlist`);
    }
  }
}
