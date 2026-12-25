import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { ApiVersionInterceptor } from './api-version.interceptor.js';

describe('ApiVersionInterceptor', () => {
  it('adds version to object JSON bodies', async () => {
    const interceptor = new ApiVersionInterceptor();
    const context = {} as ExecutionContext;
    const next: CallHandler = {
      handle: () => of({ status: 'ok' }),
    };

    const body = await lastValueFrom(interceptor.intercept(context, next));
    expect(body).toMatchObject({ status: 'ok' });
    const version = (body as { version?: string }).version;
    expect(typeof version).toBe('string');
    expect(version?.length).toBeGreaterThan(0);
  });

  it('wraps non-object bodies', async () => {
    const interceptor = new ApiVersionInterceptor();
    const next: CallHandler = { handle: () => of(['a']) };

    const body = await lastValueFrom(
      interceptor.intercept({} as ExecutionContext, next),
    );
    expect(body).toMatchObject({ data: ['a'] });
    expect(typeof (body as { version?: string }).version).toBe('string');
  });
});