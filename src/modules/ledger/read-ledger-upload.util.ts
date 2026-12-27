import '@fastify/multipart';
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';

export type LedgerMultipart = {
  file: Buffer | undefined;
  fileName: string | undefined;
  fields: Record<string, string>;
};

export async function readLedgerUpload(
  req: FastifyRequest,
  fileRequired: boolean,
): Promise<LedgerMultipart> {
  if (!req.isMultipart()) {
    if (fileRequired) {
      throw new BadRequestException({
        code: 'MULTIPART_REQUIRED',
        message: 'Request must be multipart/form-data',
      });
    }
    return { file: undefined, fileName: undefined, fields: {} };
  }
  return collectParts(req, fileRequired);
}

async function collectParts(
  req: FastifyRequest,
  fileRequired: boolean,
): Promise<LedgerMultipart> {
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
  if (fileRequired && !file) {
    throw new BadRequestException({
      code: 'FILE_REQUIRED',
      message: 'A file part is required',
    });
  }
  return { file, fileName, fields };
}
