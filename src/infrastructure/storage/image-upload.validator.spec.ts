import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_BYTES,
  buildPhotoObjectKey,
  isValidPhotoObjectKey,
  validateImageUpload,
} from './image-upload.validator.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const WEBP = Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'ascii');

describe('validateImageUpload', () => {
  it('accepts JPEG, PNG and WebP by magic bytes', () => {
    expect(validateImageUpload(JPEG).extension).toBe('jpg');
    expect(validateImageUpload(PNG).contentType).toBe('image/png');
    expect(validateImageUpload(WEBP).contentType).toBe('image/webp');
  });

  it('rejects content that is not an allowed image (e.g. HTML/GIF)', () => {
    expect(() => validateImageUpload(Buffer.from('<html></html>'))).toThrow(
      BadRequestException,
    );
    expect(() => validateImageUpload(Buffer.from('GIF89a......'))).toThrow(
      BadRequestException,
    );
  });

  it('rejects empty and oversized files', () => {
    expect(() => validateImageUpload(Buffer.alloc(0))).toThrow(
      BadRequestException,
    );
    const big = Buffer.concat([JPEG, Buffer.alloc(MAX_IMAGE_BYTES)]);
    expect(() => validateImageUpload(big)).toThrow(PayloadTooLargeException);
  });
});

describe('photo object keys', () => {
  it('are server generated as gate-photos/YYYY/MM/<uuid>.<ext>', () => {
    const key = buildPhotoObjectKey('png', new Date('2026-03-05T00:00:00Z'));
    expect(key).toMatch(/^gate-photos\/2026\/03\/[0-9a-f-]{36}\.png$/);
    expect(isValidPhotoObjectKey(key)).toBe(true);
  });

  it('reject path traversal and foreign paths', () => {
    expect(isValidPhotoObjectKey('../../etc/passwd')).toBe(false);
    expect(isValidPhotoObjectKey('gate-photos/../x.jpg')).toBe(false);
    expect(isValidPhotoObjectKey('kyc/secret.jpg')).toBe(false);
  });
});
