import { randomUUID } from 'node:crypto';
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export type ValidatedImage = { contentType: string; extension: string };

function detectImageType(buf: Buffer): ValidatedImage | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { contentType: 'image/jpeg', extension: 'jpg' };
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length >= 8 && png.every((byte, i) => buf[i] === byte)) {
    return { contentType: 'image/png', extension: 'png' };
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { contentType: 'image/webp', extension: 'webp' };
  }
  return null;
}

/** Verifies size + magic bytes. The client-declared Content-Type is ignored. */
export function validateImageUpload(body: Buffer): ValidatedImage {
  if (body.length === 0) {
    throw new BadRequestException({
      code: 'EMPTY_FILE',
      message: 'Uploaded file is empty',
    });
  }
  if (body.length > MAX_IMAGE_BYTES) {
    throw new PayloadTooLargeException({
      code: 'FILE_TOO_LARGE',
      message: 'Image must be 2MB or smaller',
    });
  }
  const detected = detectImageType(body);
  if (!detected) {
    throw new BadRequestException({
      code: 'UNSUPPORTED_MEDIA',
      message: 'Only JPEG, PNG and WebP images are allowed',
    });
  }
  return detected;
}

/** Server-generated key: never derived from any client-supplied name or path. */
export function buildPhotoObjectKey(extension: string, now = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `gate-photos/${year}/${month}/${randomUUID()}.${extension}`;
}

export const PHOTO_KEY_PATTERN =
  /^gate-photos\/\d{4}\/\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export function isValidPhotoObjectKey(key: string): boolean {
  return PHOTO_KEY_PATTERN.test(key);
}
