# SpendSense Web

TanStack Start + Nitro dashboard for SpendSense cloud sync, scaffolded from
the Kiranism dashboard template (see `TEMPLATE.md` for the pinned commit,
BaseUI verification, and what was gutted). The demo surface is removed; this
is the empty themed shell (dashboard layout, settings shells, data-table
infrastructure, `/api/health`) that the Cloud Sync tasks build on.

This app uses **Bun only** — the mobile root keeps pnpm, but never run pnpm
inside this directory.

```bash
bun install
bun run dev        # http://localhost:3000
bun run typecheck
bun run test
bun run build
bun run lint
bun run format:check
```

Environment variables are documented in `.env.example` (no real values are
committed). Cloudflare Workers wiring, the database, and auth backend land in
later tasks.
