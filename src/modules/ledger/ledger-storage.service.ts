import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OBJECT_STORAGE,
  type IObjectStorage,
  type StoredObject,
} from '../../common/interfaces/object-storage.interface.js';
import {
  LEDGER_RECEIPTS_BUCKET,
  assertPrivateBucketKey,
  buildPrivateBucketKey,
} from '../../infrastructure/storage/private-bucket-key.js';
import {
  sanitizePrivateFileName,
  validatePrivateFile,
} from '../../infrastructure/storage/private-file.validator.js';
import { isAllowedStorageBucket } from '../../infrastructure/storage/storage-buckets.js';

export type StoredReceipt = {
  storageKey: string;
  mimeType: string;
  fileName: string;
};

@Injectable()
export class LedgerStorageService {
  constructor(
    @Inject(OBJECT_STORAGE) private readonly storage: IObjectStorage,
  ) {}

  async upload(
    body: Buffer,
    originalName: string | undefined,
  ): Promise<StoredReceipt> {
    this.assertBucket();
    const file = validatePrivateFile(body);
    const storageKey = buildPrivateBucketKey(
      LEDGER_RECEIPTS_BUCKET,
      file.extension,
    );
    assertPrivateBucketKey(storageKey, LEDGER_RECEIPTS_BUCKET);
    await this.storage.putObject(
      LEDGER_RECEIPTS_BUCKET,
      storageKey,
      body,
      file.contentType,
    );
    return {
      storageKey,
      mimeType: file.contentType,
      fileName: sanitizePrivateFileName(originalName, file.extension),
    };
  }

  async fetch(storageKey: string): Promise<StoredObject> {
    this.assertBucket();
    assertPrivateBucketKey(storageKey, LEDGER_RECEIPTS_BUCKET);
    const object = await this.storage.getObject(
      LEDGER_RECEIPTS_BUCKET,
      storageKey,
    );
    if (!object) {
      throw new NotFoundException('Receipt not found');
    }
    return object;
  }

  private assertBucket(): void {
    if (!isAllowedStorageBucket(LEDGER_RECEIPTS_BUCKET)) {
      throw new BadRequestException({
        code: 'INVALID_BUCKET',
        message: 'ledger-receipts is not an allowed storage bucket',
      });
    }
  }
}
