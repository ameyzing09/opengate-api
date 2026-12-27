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
  KYC_VAULT_BUCKET,
  assertKycVaultKey,
  buildKycVaultKey,
} from '../../infrastructure/storage/kyc-vault-key.js';
import {
  sanitizeKycFileName,
  validateKycUpload,
} from '../../infrastructure/storage/kyc-upload.validator.js';
import { isAllowedStorageBucket } from '../../infrastructure/storage/storage-buckets.js';

export type StoredKycObject = {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  fileName: string;
};

@Injectable()
export class KycStorageService {
  constructor(
    @Inject(OBJECT_STORAGE) private readonly storage: IObjectStorage,
  ) {}

  async upload(
    flatId: string,
    body: Buffer,
    originalName: string | undefined,
  ): Promise<StoredKycObject> {
    this.assertVaultBucket();
    const file = validateKycUpload(body);
    const storageKey = buildKycVaultKey(flatId, file.extension);
    assertKycVaultKey(storageKey, flatId);
    await this.storage.putObject(
      KYC_VAULT_BUCKET,
      storageKey,
      body,
      file.contentType,
    );
    return {
      storageKey,
      mimeType: file.contentType,
      sizeBytes: body.length,
      fileName: sanitizeKycFileName(originalName, file.extension),
    };
  }

  async fetch(storageKey: string, flatId: string): Promise<StoredObject> {
    this.assertVaultBucket();
    assertKycVaultKey(storageKey, flatId);
    const object = await this.storage.getObject(KYC_VAULT_BUCKET, storageKey);
    if (!object) {
      throw new NotFoundException('KYC document not found');
    }
    return object;
  }

  private assertVaultBucket(): void {
    if (!isAllowedStorageBucket(KYC_VAULT_BUCKET)) {
      throw new BadRequestException({
        code: 'INVALID_BUCKET',
        message: 'kyc-vault is not an allowed storage bucket',
      });
    }
  }
}
