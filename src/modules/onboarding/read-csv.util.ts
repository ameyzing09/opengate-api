import '@fastify/multipart';
import { BadRequestException } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';

const MAX_CSV_BYTES = 2 * 1024 * 1024;

export async function readCsvPayload(
  req: FastifyRequest,
  csvField: string | undefined,
): Promise<string> {
  if (req.isMultipart()) {
    return readMultipartCsv(req);
  }
  if (!csvField || csvField.trim().length === 0) {
    throw new BadRequestException({
      code: 'CSV_REQUIRED',
      message: 'CSV text is required',
    });
  }
  return csvField;
}

async function readMultipartCsv(req: FastifyRequest): Promise<string> {
  let csv: string | undefined;
  for await (const part of req.parts()) {
    if (part.type === 'file') {
      const buf = await part.toBuffer();
      if (buf.length > MAX_CSV_BYTES) {
        throw new BadRequestException({
          code: 'CSV_TOO_LARGE',
          message: 'CSV file is too large',
        });
      }
      csv = buf.toString('utf8');
    } else if (part.fieldname === 'csv') {
      csv = String(part.value);
    }
  }
  if (!csv || csv.trim().length === 0) {
    throw new BadRequestException({
      code: 'CSV_REQUIRED',
      message: 'CSV text is required',
    });
  }
  return csv;
}
