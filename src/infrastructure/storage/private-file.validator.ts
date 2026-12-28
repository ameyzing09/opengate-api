import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

export const MAX_PRIVATE_FILE_BYTES = 5 * 1024 * 1024;

export type ValidatedPrivateFile = {
  contentType: string;
  extension: string;
};

function detectPrivateFileType(buf: Buffer): ValidatedPrivateFile | null {
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') {
    return { contentType: 'application/pdf', extension: 'pdf' };
  }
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

/** Magic-byte verification. Client Content-Type is ignored. */
export function validatePrivateFile(body: Buffer): ValidatedPrivateFile {
  if (body.length === 0) {
    throw new BadRequestException({
      code: 'EMPTY_FILE',
      message: 'Uploaded file is empty',
    });
  }
  if (body.length > MAX_PRIVATE_FILE_BYTES) {
    throw new PayloadTooLargeException({
      code: 'FILE_TOO_LARGE',
      message: 'File must be 5MB or smaller',
    });
  }
  const detected = detectPrivateFileType(body);
  if (!detected) {
    throw new BadRequestException({
      code: 'UNSUPPORTED_MEDIA',
      message: 'Only PDF, JPEG, PNG and WebP files are allowed',
    });
  }
  return detected;
}

export function sanitizePrivateFileName(
  raw: string | undefined,
  ext: string,
): string {
  const base = (raw ?? `document.${ext}`)
    .replace(/[/\\]/g, '')
    .replace(/[^\w.\- ()]/g, '_')
    .slice(0, 140);
  return base.length > 0 ? base : `document.${ext}`;
}
