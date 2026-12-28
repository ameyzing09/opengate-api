import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const hooksDir = path.join(root, '.githooks');

if (!existsSync(path.join(root, '.git'))) {
  process.exit(0);
}

if (!existsSync(hooksDir)) {
  console.warn('opengate-api: .githooks missing; skipping hook install');
  process.exit(0);
}

execSync('git config core.hooksPath .githooks', { cwd: root, stdio: 'inherit' });