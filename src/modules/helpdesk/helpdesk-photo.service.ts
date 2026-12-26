import {
  BadRequestException,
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
  HELPDESK_PHOTO_BUCKET,
  buildHelpdeskPhotoKey,
  isValidHelpdeskPhotoKey,
} from '../../infrastructure/storage/helpdesk-photo-key.js';
import { validateImageUpload } from '../../infrastructure/storage/image-upload.validator.js';
import { HelpdeskRepository } from './helpdesk.repository.js';

export type HelpdeskPhotoKind = 'issue' | 'resolution';

@Injectable()
export class HelpdeskPhotoService {
  constructor(
    private readonly repository: HelpdeskRepository,
    @Inject(OBJECT_STORAGE) private readonly storage: IObjectStorage,
  ) {}

  async upload(body: Buffer): Promise<{ photoToken: string }> {
    const image = validateImageUpload(body);
    const key = buildHelpdeskPhotoKey(image.extension);
    await this.storage.putObject(
      HELPDESK_PHOTO_BUCKET,
      key,
      body,
      image.contentType,
    );
    return { photoToken: key };
  }

  async assertStoredKey(key: string | undefined): Promise<string | null> {
    if (!key) {
      return null;
    }
    if (!isValidHelpdeskPhotoKey(key)) {
      throw new BadRequestException({
        code: 'INVALID_PHOTO_KEY',
        message: 'Photo token is not a helpdesk-photos object',
      });
    }
    const stored = await this.storage.getObject(HELPDESK_PHOTO_BUCKET, key);
    if (!stored) {
      throw new BadRequestException({
        code: 'PHOTO_NOT_FOUND',
        message: 'Photo token does not match an uploaded image',
      });
    }
    return key;
  }

  async fetch(
    user: AuthenticatedUser,
    ticketId: string,
    kind: HelpdeskPhotoKind,
  ): Promise<StoredObject> {
    const ticket = await this.repository.findById(ticketId);
    this.assertMayView(user, ticket?.flatId ?? null, Boolean(ticket));
    const key =
      kind === 'issue' ? ticket?.issuePhotoKey : ticket?.resolutionPhotoKey;
    if (!ticket || !key || !isValidHelpdeskPhotoKey(key)) {
      throw new NotFoundException('Photo not found');
    }
    const object = await this.storage.getObject(HELPDESK_PHOTO_BUCKET, key);
    if (!object) {
      throw new NotFoundException('Photo not found');
    }
    return object;
  }

  private assertMayView(
    user: AuthenticatedUser,
    flatId: string | null,
    exists: boolean,
  ): void {
    if (user.role === Role.RESIDENT) {
      if (!user.flatId) {
        throw new ForbiddenException('Resident has no assigned flat');
      }
      if (!exists || flatId !== user.flatId) {
        throw new NotFoundException('Photo not found');
      }
      return;
    }
    if (!exists) {
      throw new NotFoundException('Photo not found');
    }
  }
}
