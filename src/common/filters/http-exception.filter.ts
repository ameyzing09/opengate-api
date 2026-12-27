import {
  ArgumentsHost,
  Catch,
  ConflictException,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { DomainTransitionException } from '../domain/domain-transition.exception.js';
import {
  buildFromHttpException,
  buildInternalServerError,
} from './build-http-error-response.js';
import { mapPrismaError } from './map-prisma-error.js';
import type { HttpErrorResponse } from './http-error-response.interface.js';

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const payload = this.toErrorPayload(exception);

    void response.status(payload.statusCode).send(payload);
  }

  private toErrorPayload(exception: unknown): HttpErrorResponse {
    if (exception instanceof HttpException) {
      return buildFromHttpException(exception);
    }

    if (exception instanceof DomainTransitionException) {
      return buildFromHttpException(
        new ConflictException({
          code: 'ILLEGAL_TRANSITION',
          message: exception.message,
        }),
      );
    }

    const mapped = mapPrismaError(exception);
    if (mapped) {
      return buildFromHttpException(mapped);
    }

    this.logUnhandled(exception);
    return buildInternalServerError();
  }

  private logUnhandled(exception: unknown): void {
    if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
      return;
    }
    this.logger.error('Unhandled exception');
  }
}