import {
  ArgumentsHost,
  BadRequestException,
  HttpStatus,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DomainTransitionException } from '../domain/domain-transition.exception.js';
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

  it('maps DomainTransitionException to 409 ILLEGAL_TRANSITION', () => {
    const send = vi.fn();
    const status = vi.fn().mockReturnValue({ send });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;

    new GlobalHttpExceptionFilter().catch(
      new DomainTransitionException('Cannot reopen', 'CLOSED', 'OPEN'),
      host,
    );

    const payload = send.mock.calls[0]?.[0] as {
      statusCode: number;
      code: string;
    };
    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(payload).toMatchObject({
      statusCode: HttpStatus.CONFLICT,
      code: 'ILLEGAL_TRANSITION',
    });
  });

  it('maps exclusion_violation to 409 BOOKING_SLOT_CONFLICT', () => {
    const send = vi.fn();
    const status = vi.fn().mockReturnValue({ send });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;

    new GlobalHttpExceptionFilter().catch(
      new Error('exclusion_violation 23P01 amenity_bookings_no_overlap_excl'),
      host,
    );

    const payload = send.mock.calls[0]?.[0] as { code: string };
    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(payload.code).toBe('BOOKING_SLOT_CONFLICT');
  });
});
