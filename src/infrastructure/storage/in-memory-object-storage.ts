import { Injectable } from '@nestjs/common';
import type {
  IObjectStorage,
  StoredObject,
  StoredObjectRef,
} from '../../common/interfaces/object-storage.interface.js';
import { isAllowedStorageBucket } from './storage-buckets.js';

/** Test / local fallback used when STORAGE_DRIVER=memory. */
@Injectable()
export class InMemoryObjectStorage implements IObjectStorage {
  private readonly objects = new Map<string, StoredObject>();

  putObject(
    bucket: string,
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<StoredObjectRef> {
    this.assertBucket(bucket);
    this.objects.set(`${bucket}/${key}`, { body, contentType });
    return Promise.resolve({ bucket, key });
  }

  getObject(bucket: string, key: string): Promise<StoredObject | null> {
    this.assertBucket(bucket);
    return Promise.resolve(this.objects.get(`${bucket}/${key}`) ?? null);
  }

  private assertBucket(bucket: string): void {
    if (!isAllowedStorageBucket(bucket)) {
      throw new Error(`Bucket ${bucket} is not in the storage allowlist`);
    }
  }
}
