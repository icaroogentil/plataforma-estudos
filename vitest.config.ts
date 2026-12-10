import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
  resolve: { alias: { 'node:sqlite': fileURLToPath(new URL('./web/src/test-support/sqlite-shim.ts', import.meta.url)) } },
  test: {
    globals: true,
    include: ['server/**/*.test.ts', 'shared/**/*.test.ts', 'web/src/**/*.test.{ts,tsx}'],
  },
});
