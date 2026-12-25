import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getAppVersion, resetAppVersionCacheForTests } from './get-app-version.js';

describe('getAppVersion', () => {
  beforeEach(() => {
    resetAppVersionCacheForTests();
  });

  afterEach(() => {
    resetAppVersionCacheForTests();
  });

  it('returns semver from package.json', () => {
    expect(getAppVersion()).toMatch(/^\d+\.\d+\.\d+$/);
  });
});