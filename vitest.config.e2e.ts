import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    env: { STORAGE_DRIVER: 'memory' },
    root: './',
    include: ['**/*.e2e-spec.ts'],
  },
});
