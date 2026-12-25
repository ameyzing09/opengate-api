import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let cachedVersion: string | undefined;

/** @internal Vitest-only — clears memoized version between tests. */
export function resetAppVersionCacheForTests(): void {
  cachedVersion = undefined;
}

/** Release semver from `package.json` (agents bump patch/minor/major before each API deploy). */
export function getAppVersion(): string {
  if (cachedVersion !== undefined) {
    return cachedVersion;
  }

  cachedVersion = readVersionFromPackageJson();
  return cachedVersion;
}

function readVersionFromPackageJson(): string {
  const packagePath = join(import.meta.dirname, '../../../package.json');
  const raw = readFileSync(packagePath, 'utf8');
  const parsed = JSON.parse(raw) as { version?: string };
  const version = parsed.version?.trim();
  if (version === undefined || version.length === 0) {
    throw new Error('package.json version is missing');
  }
  return version;
}