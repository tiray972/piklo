import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname) } },
  esbuild: { jsx: 'automatic' },
  test: { include: ['platform/**/*.test.ts', 'platform/**/*.test.tsx'], environment: 'node' },
});
