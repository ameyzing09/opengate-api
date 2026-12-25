import {
  ArgumentsHost,
  BadRequestException,
  HttpStatus,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { GlobalHttpExceptionFilter } from './http-exception.filter.js';

describe('GlobalHttpExceptionFilter', () => {
  it('responds with consistent JSON for HttpException', () => {
    const send = vi.fn();
    const status = vi.fn().mockReturnValue({ send });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;

    new GlobalHttpExceptionFilter().catch(
      new BadRequestException('Invalid decision status'),
      host,
    );

    const payload = send.mock.calls[0]?.[0] as {
      statusCode: number;
      code: string;
      message: string;
      version: string;
    };
    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(payload).toMatchObject({
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'BAD_REQUEST',
      message: 'Invalid decision status',
    });
    expect(payload.version.length).toBeGreaterThan(0);
  });

  it('never leaks stack traces for unknown errors', () => {
    const send = vi.fn();
    const status = vi.fn().mockReturnValue({ send });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;

    new GlobalHttpExceptionFilter().catch(new Error('db connection leaked'), host);

    const payload = send.mock.calls[0]?.[0] as {
      statusCode: number;
      code: string;
      message: string;
      version: string;
    };
    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(payload).toMatchObject({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    });
    expect(payload.version.length).toBeGreaterThan(0);
    expect(payload).not.toHaveProperty('stack');
  });
});