import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const minimums = { lines: 80, functions: 80, branches: 80, statements: 80 };

export default defineConfig({
  resolve: {
    // Lets the documented examples import the package by name without a build.
    alias: { graphbase: fileURLToPath(new URL('./src/index.ts', import.meta.url)) },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // Vitest 4 counts files that no test loads only when `include` is set.
      include: ['src/**/*.ts'],
      reporter: ['text', 'html', 'lcov'],
      exclude: ['node_modules/', 'dist/', 'tests/'],
      thresholds: {
        // All files together, then each module
        ...minimums,
        'src/bundle/**': minimums,
        'src/core/**': minimums,
        'src/operations/**': minimums,
        'src/schema/**': minimums,
        'src/storage/**': minimums,
      },
    },
  },
});
