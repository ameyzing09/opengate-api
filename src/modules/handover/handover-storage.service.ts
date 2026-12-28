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
  GOVERNANCE_DOCS_BUCKET,
  assertPrivateBucketKey,
  buildPrivateBucketKey,
} from '../../infrastructure/storage/private-bucket-key.js';
import {
  sanitizePrivateFileName,
  validatePrivateFile,
} from '../../infrastructure/storage/private-file.validator.js';
import { isAllowedStorageBucket } from '../../infrastructure/storage/storage-buckets.js';

export type StoredGovernanceObject = {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  fileName: string;
};

@Injectable()
export class HandoverStorageService {
  constructor(
    @Inject(OBJECT_STORAGE) private readonly storage: IObjectStorage,
  ) {}

  async upload(
    body: Buffer,
    originalName: string | undefined,
  ): Promise<StoredGovernanceObject> {
    this.assertBucket();
    const file = validatePrivateFile(body);
    const storageKey = buildPrivateBucketKey(
      GOVERNANCE_DOCS_BUCKET,
      file.extension,
    );
    assertPrivateBucketKey(storageKey, GOVERNANCE_DOCS_BUCKET);
    await this.storage.putObject(
      GOVERNANCE_DOCS_BUCKET,
      storageKey,
      body,
      file.contentType,
    );
    return {
      storageKey,
      mimeType: file.contentType,
      sizeBytes: body.length,
      fileName: sanitizePrivateFileName(originalName, file.extension),
    };
  }

  async fetch(storageKey: string): Promise<StoredObject> {
    this.assertBucket();
    assertPrivateBucketKey(storageKey, GOVERNANCE_DOCS_BUCKET);
    const object = await this.storage.getObject(
      GOVERNANCE_DOCS_BUCKET,
      storageKey,
    );
    if (!object) {
      throw new NotFoundException('Governance document not found');
    }
    return object;
  }

  private assertBucket(): void {
    if (!isAllowedStorageBucket(GOVERNANCE_DOCS_BUCKET)) {
      throw new BadRequestException({
        code: 'INVALID_BUCKET',
        message: 'governance-docs is not an allowed storage bucket',
      });
    }
  }
}
