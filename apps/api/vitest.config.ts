import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      include: [
        'src/auth/**/*.ts',
        'src/security.ts',
        'src/library/**/*.ts',
        'src/reviews/**/*.ts',
        'src/social/**/*.ts',
        'src/notifications/**/*.ts',
        'src/realtime/**/*.ts',
        'src/recommendations/**/*.ts',
        'src/analytics/**/*.ts',
      ],
      exclude: ['**/*.test.ts'],
    },
  },
});
