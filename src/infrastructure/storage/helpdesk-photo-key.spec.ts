import { describe, expect, it } from 'vitest';
import {
  buildHelpdeskPhotoKey,
  isValidHelpdeskPhotoKey,
} from './helpdesk-photo-key.js';

describe('helpdesk photo keys', () => {
  it('are server generated as helpdesk-photos/<uuid>.<ext>', () => {
    const key = buildHelpdeskPhotoKey('webp');
    expect(key).toMatch(
      /^helpdesk-photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/,
    );
    expect(isValidHelpdeskPhotoKey(key)).toBe(true);
  });

  it('reject path traversal and foreign bucket prefixes', () => {
    expect(isValidHelpdeskPhotoKey('../../etc/passwd')).toBe(false);
    expect(isValidHelpdeskPhotoKey('helpdesk-photos/../x.jpg')).toBe(false);
    expect(isValidHelpdeskPhotoKey('gate-photos/2026/01/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg')).toBe(
      false,
    );
    expect(isValidHelpdeskPhotoKey('kyc-vault/secret.jpg')).toBe(false);
  });
});
