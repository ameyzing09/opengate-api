import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getAppVersion, resetAppVersionCacheForTests } from './get-app-version.js';

describe('getAppVersion', () => {
  const original = process.env.APP_VERSION;

  beforeEach(() => {
    resetAppVersionCacheForTests();
  });

  afterEach(() => {
    resetAppVersionCacheForTests();
    if (original === undefined) {
      delete process.env.APP_VERSION;
    } else {
      process.env.APP_VERSION = original;
    }
  });

  it('prefers APP_VERSION when set', () => {
    process.env.APP_VERSION = '2025.12.25+abc1234';
    expect(getAppVersion()).toBe('2025.12.25+abc1234');
  });

  it('falls back to package.json version', () => {
    delete process.env.APP_VERSION;
    expect(getAppVersion()).toMatch(/^\d+\.\d+\.\d+$/);
  });
});