import '@fastify/multipart';
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';

/** Reads the first multipart file part into memory (size capped by the plugin). */
export async function readUploadedFile(req: FastifyRequest): Promise<Buffer> {
  if (!req.isMultipart()) {
    throw new BadRequestException({
      code: 'MULTIPART_REQUIRED',
      message: 'Request must be multipart/form-data',
    });
  }
  const part = await req.file();
  if (!part) {
    throw new BadRequestException({
      code: 'FILE_REQUIRED',
      message: 'A file part is required',
    });
  }
  try {
    return await part.toBuffer();
  } catch (error) {
    if ((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
      throw new PayloadTooLargeException({
        code: 'FILE_TOO_LARGE',
        message: 'Image must be 2MB or smaller',
      });
    }
    throw error;
  }
}
