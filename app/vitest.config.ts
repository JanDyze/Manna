import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: { __APP_VERSION__: '"test"', __APP_BUILD__: '"test"' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
