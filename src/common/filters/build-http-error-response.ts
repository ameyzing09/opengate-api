import { HttpException, HttpStatus } from '@nestjs/common';
import { withApiVersion } from '../version/with-api-version.js';
import type {
  HttpErrorResponse,
  NestHttpExceptionBody,
} from './http-error-response.interface.js';

const STATUS_DEFAULT_CODE: Readonly<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'UNPROCESSABLE_ENTITY',
  [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'INTERNAL_SERVER_ERROR',
};

const VALIDATION_FAILED_MESSAGE = 'Validation failed';
const INTERNAL_ERROR_MESSAGE = 'Internal server error';

export function defaultCodeForStatus(status: number): string {
  return STATUS_DEFAULT_CODE[status] ?? 'HTTP_ERROR';
}

export function buildInternalServerError(): HttpErrorResponse {
  return withApiVersion({
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    code: defaultCodeForStatus(HttpStatus.INTERNAL_SERVER_ERROR),
    message: INTERNAL_ERROR_MESSAGE,
  });
}

export function buildFromHttpException(exception: HttpException): HttpErrorResponse {
  const status = exception.getStatus();
  const raw = exception.getResponse();

  if (typeof raw === 'string') {
    return withApiVersion({
      statusCode: status,
      code: defaultCodeForStatus(status),
      message: raw,
    });
  }

  return normalizeObjectBody(status, raw);
}

function normalizeObjectBody(
  status: number,
  body: NestHttpExceptionBody,
): HttpErrorResponse {
  const code = resolveCode(status, body);
  const { message, details } = resolveMessageAndDetails(body);

  const payload: Omit<HttpErrorResponse, 'version'> = {
    statusCode: status,
    code,
    message,
  };

  if (details !== undefined && details.length > 0) {
    payload.details = details;
  }

  return withApiVersion(payload);
}

function resolveCode(status: number, body: NestHttpExceptionBody): string {
  if (typeof body.code === 'string' && body.code.trim().length > 0) {
    return body.code.trim();
  }
  return defaultCodeForStatus(status);
}

function resolveMessageAndDetails(body: NestHttpExceptionBody): {
  message: string;
  details: string[] | undefined;
} {
  const explicitDetails = toStringArray(body.details);
  const rawMessage = body.message;

  if (Array.isArray(rawMessage)) {
    const validationDetails =
      rawMessage.length > 0 ? rawMessage.map(String) : undefined;
    return {
      message: VALIDATION_FAILED_MESSAGE,
      details: explicitDetails ?? validationDetails,
    };
  }

  if (typeof rawMessage === 'string' && rawMessage.length > 0) {
    return { message: rawMessage, details: explicitDetails };
  }

  return {
    message: VALIDATION_FAILED_MESSAGE,
    details: explicitDetails,
  };
}

function toStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length === 0) {
    return undefined;
  }
  return value.map(String);
}