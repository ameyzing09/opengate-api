import { randomUUID } from 'node:crypto';

export const HELPDESK_PHOTO_BUCKET = 'helpdesk-photos';

export const HELPDESK_PHOTO_KEY_PATTERN =
  /^helpdesk-photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

/** Server-generated key: never derived from any client-supplied name or path. */
export function buildHelpdeskPhotoKey(extension: string): string {
  return `${HELPDESK_PHOTO_BUCKET}/${randomUUID()}.${extension}`;
}

export function isValidHelpdeskPhotoKey(key: string): boolean {
  return HELPDESK_PHOTO_KEY_PATTERN.test(key);
}
