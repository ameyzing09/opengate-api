import { getAppVersion } from './get-app-version.js';

export type WithApiVersion<T extends object> = T & { version: string };

export function withApiVersion<T extends object>(payload: T): WithApiVersion<T> {
  return { ...payload, version: getAppVersion() };
}

export function attachVersionToResponseBody(data: unknown): WithApiVersion<Record<string, unknown>> {
  if (data === null || data === undefined) {
    return withApiVersion({});
  }

  if (typeof data === 'object' && !Array.isArray(data)) {
    return withApiVersion(data as Record<string, unknown>);
  }

  return withApiVersion({ data });
}