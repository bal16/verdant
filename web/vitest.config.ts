import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// A dedicated config keeps Vitest from loading the app's vite.config.ts,
// whose devtools/Nitro plugins pull React's CJS entry into Vite's module
// runner and print a spurious `ReferenceError: module is not defined` trace
// (react/index.js) even though every test passes.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}']
  }
});
