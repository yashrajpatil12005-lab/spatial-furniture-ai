import { defineConfig, configDefaults } from 'vitest/config';
import path from 'path';

export default defineConfig({
  envDir: false,
  test: {
    env: {
      METADATA_SERVER_DETECTION: 'none',
    },
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    exclude: [
      ...configDefaults.exclude,
      '**/*.integration.test.ts',
      '**/emulator/**',
    ],
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
});
