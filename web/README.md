# Verdant Web

Cloud Sync backend, read-only web dashboard, and MCP server for Verdant.
Built on TanStack Start with the Cloudflare Vite plugin (Workers target) and
PostgreSQL/Drizzle, forked from the Kiranism dashboard template (see
`TEMPLATE.md` for the pinned commit, BaseUI verification, driver notes, and
deployment recipe).

**Status:** implemented and verified locally against compose Postgres, but
**not deployed** — deployment to Cloudflare Workers + Neon PostgreSQL is
deferred until the owner returns. Local JSON sync on mobile remains the
offline path.

## What is in here

- **Auth:** Better Auth with Google sign-in only, gated by an invite
  allowlist (an unredeemed invite for the Google email must exist; the first
  invited `ADMIN_EMAIL` account is admin). Web uses cookie sessions.
- **Sync API:** `POST /api/sync/push` and `GET /api/sync/pull` with batch
  last-write-wins merging, tombstones, foreign-key-safe order, and
  per-user `serverRevision` cursor.
- **Dashboard:** session-guarded overview, transactions, analytics, budgets,
  and settings pages; account panel for profile, sessions, data export,
  account deletion, and admin invite management.
- **API tokens and MCP:** Settings → API Tokens manages personal access
  tokens (`read` or `read_write`). The Streamable HTTP MCP endpoint lives at
  `/api/mcp` (local: `http://localhost:3000/api/mcp`) with
  `Authorization: Bearer <token>`.
- **Health:** `/api/health`.

## Tooling

This app uses **Bun only** — the mobile root keeps pnpm, but never run pnpm
inside this directory. Linting/formatting use OxLint and OxFmt from the
template; tests use Vitest. See `src/` layout: `routes/`, `features/`,
`server/`, `components/ui/` (shadcn BaseUI primitives).

```bash
bun install
bun run dev        # http://localhost:3000 (workerd; see note below)
bun run dev:node   # local browser/SSR dev against compose Postgres
bun run typecheck
bun run test
bun run build
bun run lint
bun run format:check
```

Use `bun run dev:node` for local browser development and Google sign-in
consent flows: the workerd/Miniflare dev server cannot reliably reuse a local
`pg` Pool across requests. `bun run dev` is kept for workerd-parity checks.

## Local setup

1. Copy `.env.example` to `.env` and fill in the values (never commit real
   secrets). Workers dev reads `.dev.vars` instead (see `.dev.vars.example`).
2. Start PostgreSQL: `podman compose -f web/compose.yml up -d postgres`
   (or `docker compose -f web/compose.yml up -d postgres`).
3. Apply migrations: `bun run db:migrate`.
4. Seed the first admin invite: `ADMIN_EMAIL=you@example.com bun run seed:admin`.
5. Start the app: `bun run dev:node`.

Environment variables are documented in `.env.example`: `DATABASE_URL`,
`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, and optional `ADMIN_EMAIL`.

## Scripts

| Script | Purpose |
| --- | --- |
| `bun run dev` | Vite dev server (workerd via Cloudflare plugin) |
| `bun run dev:node` | Vite dev server with SSR in the Node/Bun host (local dev) |
| `bun run build` | Production build + TypeScript check |
| `bun run preview` | Preview the production build |
| `bun run deploy` | Build and deploy with Wrangler |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run test` | Vitest suite |
| `bun run lint` | OxLint + deprecated-API type-aware pass |
| `bun run format:check` | Verify formatting with OxFmt |
| `bun run db:generate` | Generate a Drizzle migration |
| `bun run db:migrate` | Apply Drizzle migrations |
| `bun run seed:admin` | Seed an admin invite for `ADMIN_EMAIL` |
| `bun run cf-typegen` | Generate Cloudflare binding types |
