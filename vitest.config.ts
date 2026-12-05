import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: { __SITE_MODE__: JSON.stringify('preview'), __BOOKING_TEST_ADAPTER__: 'false' },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
})
