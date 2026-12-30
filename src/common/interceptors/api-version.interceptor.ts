import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { attachVersionToResponseBody } from '../version/with-api-version.js';

@Injectable()
export class ApiVersionInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (this.shouldSkip(context)) {
      return next.handle();
    }
    return next.handle().pipe(map((data: unknown) => attachVersionToResponseBody(data)));
  }

  private shouldSkip(context: ExecutionContext): boolean {
    if (typeof context.switchToHttp !== 'function') {
      return false;
    }
    const http = context.switchToHttp();
    const req = http.getRequest<{ url?: string }>();
    const reply = http.getResponse<{
      sent?: boolean;
      raw?: { headersSent?: boolean };
    }>();
    if (req?.url?.includes('/gate/entries/stream')) {
      return true;
    }
    return Boolean(reply?.sent || reply?.raw?.headersSent);
  }
}