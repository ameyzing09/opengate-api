import '@fastify/multipart';
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';

export type HandoverMultipart = {
  file: Buffer;
  fileName: string | undefined;
  fields: Record<string, string>;
};

export async function readHandoverUpload(
  req: FastifyRequest,
): Promise<HandoverMultipart> {
  if (!req.isMultipart()) {
    throw new BadRequestException({
      code: 'MULTIPART_REQUIRED',
      message: 'Request must be multipart/form-data',
    });
  }
  const fields: Record<string, string> = {};
  let file: Buffer | undefined;
  let fileName: string | undefined;
  try {
    for await (const part of req.parts()) {
      if (part.type === 'file') {
        fileName = part.filename;
        file = await part.toBuffer();
      } else {
        fields[part.fieldname] = String(part.value);
      }
    }
  } catch (error) {
    if ((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
      throw new PayloadTooLargeException({
        code: 'FILE_TOO_LARGE',
        message: 'File must be 5MB or smaller',
      });
    }
    throw error;
  }
  if (!file) {
    throw new BadRequestException({
      code: 'FILE_REQUIRED',
      message: 'A file part is required',
    });
  }
  return { file, fileName, fields };
}
