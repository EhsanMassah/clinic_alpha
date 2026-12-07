import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: { __SITE_MODE__: JSON.stringify('preview'), __BOOKING_TEST_ADAPTER__: 'false' },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/platform/**/*.test.ts'],
    environment: 'node',
    // Platform tests each start their own PostgreSQL (PGlite); run files one at a time.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
})
