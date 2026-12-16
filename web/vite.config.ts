import { cloudflare } from '@cloudflare/vite-plugin';
import { devtools } from '@tanstack/devtools-vite';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => {
  // WHY the opt-out exists (dev only): under `vite dev` the Cloudflare
  // plugin runs SSR inside workerd/Miniflare, where our cached node-postgres
  // `Pool` (client.server.ts) reuses TCP sockets across request boundaries
  // that do not survive reliably — repeated requests locally hang with
  // "Workers runtime canceled ... code had hung" (Task 4 caveat; hit by the
  // real browser Google sign-in click). Production never pools like this:
  // Workers use the neon-http branch, and the official Cloudflare Postgres
  // pattern is a new `Client` per request via Hyperdrive, which owns
  // pooling. `SPENDSENSE_DEV_NODE=1` + `vite dev` therefore omits the
  // Cloudflare plugin so SSR runs in the Node/Bun host process, where the
  // pg Pool works normally. Builds are untouched: `command === 'build'`
  // always keeps the plugin, env or not, so Workers output is unchanged.
  const useNodeSsrDev = command === 'serve' && Boolean(process.env.SPENDSENSE_DEV_NODE);

  return {
    server: { port: 3000 },
    // Vite 8 resolves tsconfig `paths` (the `@/*` alias) natively.
    resolve: { tsconfigPaths: true },
    plugins: [
      // First: the Cloudflare plugin owns the SSR environment (`ssr`), so the
      // build emits a Worker plus static assets instead of a Node server.
      // It must be listed before tanstackStart() and viteReact().
      ...(useNodeSsrDev ? [] : [cloudflare({ viteEnvironment: { name: 'ssr' } })]),
      // Strips the devtools from production builds.
      devtools(),
      tailwindcss(),
      tanstackStart(),
      // Must come after tanstackStart().
      viteReact()
    ]
  };
});
