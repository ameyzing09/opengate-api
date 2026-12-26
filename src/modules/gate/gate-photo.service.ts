import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../../common/enums/role.enum.js';
import {
  OBJECT_STORAGE,
  type IObjectStorage,
  type StoredObject,
} from '../../common/interfaces/object-storage.interface.js';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import {
  buildPhotoObjectKey,
  validateImageUpload,
} from '../../infrastructure/storage/image-upload.validator.js';
import { GateRepository } from './gate.repository.js';

export const GATE_PHOTO_BUCKET = 'gate-photos';

@Injectable()
export class GatePhotoService {
  constructor(
    private readonly gateRepository: GateRepository,
    @Inject(OBJECT_STORAGE) private readonly storage: IObjectStorage,
  ) {}

  async upload(body: Buffer): Promise<{ photoObjectKey: string }> {
    const image = validateImageUpload(body);
    const key = buildPhotoObjectKey(image.extension);
    await this.storage.putObject(GATE_PHOTO_BUCKET, key, body, image.contentType);
    return { photoObjectKey: key };
  }

  async fetch(user: AuthenticatedUser, entryId: string): Promise<StoredObject> {
    const entry = await this.gateRepository.findEntryById(entryId);
    if (!entry?.photoObjectKey) {
      throw new NotFoundException('Photo not found');
    }
    if (user.role === Role.RESIDENT) {
      if (!user.flatId) {
        throw new ForbiddenException('Resident has no assigned flat');
      }
      if (entry.flatId !== user.flatId) {
        // 404 (not 403) so other flats' entries are indistinguishable.
        throw new NotFoundException('Photo not found');
      }
    }
    const object = await this.storage.getObject(
      GATE_PHOTO_BUCKET,
      entry.photoObjectKey,
    );
    if (!object) {
      throw new NotFoundException('Photo not found');
    }
    return object;
  }
}
