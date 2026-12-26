import { Injectable } from '@nestjs/common';
import type {
  IObjectStorage,
  StoredObject,
  StoredObjectRef,
} from '../../common/interfaces/object-storage.interface.js';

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
    this.objects.set(`${bucket}/${key}`, { body, contentType });
    return Promise.resolve({ bucket, key });
  }

  getObject(bucket: string, key: string): Promise<StoredObject | null> {
    return Promise.resolve(this.objects.get(`${bucket}/${key}`) ?? null);
  }
}
