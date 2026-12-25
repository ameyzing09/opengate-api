import {
  BadRequestException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  buildFromHttpException,
  buildInternalServerError,
} from './build-http-error-response.js';

describe('buildHttpErrorResponse', () => {
  it('maps unhandled failures to a safe 500 payload', () => {
    const payload = buildInternalServerError();
    expect(payload).toMatchObject({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    });
    expect(payload.version.length).toBeGreaterThan(0);
  });

  it('maps string HttpException bodies', () => {
    const ex = new NotFoundException('Gate entry not found');
    expect(buildFromHttpException(ex)).toMatchObject({
      statusCode: HttpStatus.NOT_FOUND,
      code: 'NOT_FOUND',
      message: 'Gate entry not found',
    });
  });

  it('maps validation arrays to message plus details', () => {
    const ex = new BadRequestException({
      message: ['email must be an email', 'password is too short'],
      error: 'Bad Request',
      statusCode: 400,
    });
    expect(buildFromHttpException(ex)).toMatchObject({
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'BAD_REQUEST',
      message: 'Validation failed',
      details: ['email must be an email', 'password is too short'],
    });
  });

  it('honors explicit code and details on object bodies', () => {
    const ex = new BadRequestException({
      code: 'INVALID_DECISION_STATUS',
      message: 'Invalid decision status',
      details: ['status must be APPROVED or REJECTED'],
    });
    expect(buildFromHttpException(ex)).toMatchObject({
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'INVALID_DECISION_STATUS',
      message: 'Invalid decision status',
      details: ['status must be APPROVED or REJECTED'],
    });
  });

  it('never includes stack or error fields in the payload', () => {
    const payload = buildFromHttpException(
      new BadRequestException({
        message: 'bad',
        error: 'Bad Request',
      }),
    );
    expect(payload).not.toHaveProperty('stack');
    expect(payload).not.toHaveProperty('error');
    expect(Object.keys(payload).sort()).toEqual([
      'code',
      'message',
      'statusCode',
      'version',
    ]);
  });
});