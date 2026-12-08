import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// The Manna connector (an Edge Function in MigraineTracker) is plain TypeScript, so its tests run here with vitest.
export default defineConfig({
  test: {
    environment: 'node',
    root: fileURLToPath(new URL('../../MigraineTracker/supabase/functions/manna-mcp', import.meta.url)),
    include: ['*.test.ts'],
  },
})
