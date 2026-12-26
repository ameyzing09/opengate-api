import { Module } from '@nestjs/common';
import {
  OBJECT_STORAGE,
  type IObjectStorage,
} from '../../common/interfaces/object-storage.interface.js';
import { InMemoryObjectStorage } from './in-memory-object-storage.js';
import {
  MinioObjectStorage,
  readMinioConfig,
} from './minio-object-storage.js';

export function createObjectStorage(env: NodeJS.ProcessEnv): IObjectStorage {
  if (env.STORAGE_DRIVER === 'memory') {
    return new InMemoryObjectStorage();
  }
  return new MinioObjectStorage(readMinioConfig(env));
}

@Module({
  providers: [
    { provide: OBJECT_STORAGE, useFactory: () => createObjectStorage(process.env) },
  ],
  exports: [OBJECT_STORAGE],
})
export class StorageModule {}
