import { cloudflare } from '@cloudflare/vite-plugin';
import { devtools } from '@tanstack/devtools-vite';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 3000 },
  // Vite 8 resolves tsconfig `paths` (the `@/*` alias) natively.
  resolve: { tsconfigPaths: true },
  plugins: [
    // First: the Cloudflare plugin owns the SSR environment (`ssr`), so the
    // build emits a Worker plus static assets instead of a Node server.
    // It must be listed before tanstackStart() and viteReact().
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    // Strips the devtools from production builds.
    devtools(),
    tailwindcss(),
    tanstackStart(),
    // Must come after tanstackStart().
    viteReact()
  ]
});
