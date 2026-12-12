import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  envDir: false,

  test: {
    environment: 'node',
    globals: false,
    include: ['src/__tests__/emulator/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
  },

  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
});