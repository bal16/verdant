# Web app template provenance

SpendSense's web dashboard is a fork of the Kiranism TanStack Start dashboard
template, gutted to an empty themed shell. This file records what was pinned,
what was removed, and the tooling decisions that later tasks build on.

## Upstream pin

- Repo: https://github.com/Kiranism/tanstack-start-dashboard
- Pinned commit: `34c5fc839705a97d9a4ee970ad8b5155e693a18c` (`main` at fork time)
- Fork date: 2026-12-16
- License: MIT (see `LICENSE`, copied from upstream)

## BaseUI gate (hard gate, run before any gutting)

`baseUiVerified: true` — the pinned commit passes on `main`, so no commit
walk-back and no hand-porting was needed:

```bash
grep -rn "@radix-ui" web/package.json web/src/components/ui/ && echo FAIL || echo "no radix OK"
# no radix OK

grep -rn "@base-ui/react" web/src/components/ui/button.tsx web/src/components/ui/dialog.tsx
# src/components/ui/button.tsx:1:import { Button as ButtonPrimitive } from '@base-ui/react/button';
# src/components/ui/dialog.tsx:2:import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
```

Re-checked after gutting: 0 `@radix-ui` hits in `web/src` + `web/package.json`;
53 `@base-ui/react` imports under `web/src/components/ui/`. No `@radix-ui/*`
dependency may be added later; new shadcn primitives use the `--base base`
variants and the Base UI `render` prop pattern.

## Package manager: Bun only in `web/`

packageManager: "bun"

- `web/` uses **Bun only** (`bun install`, `bun add`, `bun run …` from `web/`),
  matching the upstream template. The committed lockfile is `web/bun.lock`.
- The mobile root keeps pnpm; its `package.json`/lockfile are untouched by
  this scaffold. Web stays Bun for lighter development, mirroring the
  owner's other Bun projects.
- Never run pnpm inside `web/` (it would climb to the root workspace).

## Root tooling decision

`rootToolingDecision: exclude web/** from root Biome and ESLint`

- Root `biome.json` (`files.includes`) and root `eslint.config.js`
  (`ignores`) exclude `web/**`. The Expo app keeps Biome + ESLint-config-expo
  at the root; `web/` has a different toolchain (Vite/Nitro, OxLint/Oxfmt
  from the template, Bun) and its own `tsconfig.json`.
- Web-side checks are the template scripts in `web/package.json`
  (`bun run lint`, `bun run format:check`, `bun run typecheck`, `bun run test`).
- Mobile-side root checks must stay green using only root files; they never
  reach into `web/`.

## What was gutted in Task 1

Deleted demo surface (features, routes, and their mock data):

- Features: `kanban`, `chat`, `ai-chat`, `notifications`, `products`,
  `users`, `react-query-demo`, `forms`, `elements`, `overview` (demo charts),
  and the whole in-memory auth feature (`iron-session` accounts,
  `features/auth/**`, `src/routes/auth.tsx`, `src/routes/auth/**`).
- Mock constants: `src/constants/*.server.ts` (product/user mock APIs).
- Demo routes: kanban, chat, ai-chat, notifications, react-query, product,
  users, forms showcase, elements showcase, plus the template's
  about/privacy/terms pages and marketing assets.
- Dead helpers that only served demos: user-nav components, GitHub CTA/stars
  buttons, product infobar content, `components/forms/demo-form.tsx`.
- Template deployment leftovers: `vercel.json`, `renovate.json`, `.github/`
  workflow stub. (Cloudflare wiring landed in Task 2: the Nitro Vite plugin
  was replaced by `@cloudflare/vite-plugin` — see §Driver.)
- Unused dependencies pruned from `package.json`: `iron-session`, `ai`,
  `@ai-sdk/react`, `match-sorter`, `uuid`, `motion`, `@faker-js/faker`, and
  the template's demo font packages (replaced by Plus Jakarta Sans).
- Review follow-up prune: `src/components/ui/kanban.tsx` (zero importers
  after gutting) and the now-unused `kanban`/`chat` icon entries, plus the
  `@dnd-kit/*` dependencies, whose only importer was that kanban primitive
  (grep-verified: zero remaining `@dnd-kit` imports in `web/src`).

Kept (shell and patterns later tasks build on):

- Root shell/router factory (`src/routes/__root.tsx`, `src/router.tsx`),
  `/api/health` server route, `createServerFn` pattern (theme-cookie reader
  in `__root.tsx`).
- Dashboard layout (sidebar/header/page scroller) and settings page shells
  (profile/account/appearance/notifications).
- Data-table infrastructure (`src/components/data-table/**`, `useDataTable`,
  parsers/filters), form field infra, status/empty/error states.
- Theme system (provider, mode toggle, selector, appearance settings),
  reduced to the single SpendSense theme below.
- Command palette: kept — after gutting it compiles unmodified because it
  only depends on `nav-config` and the theme config.
- `src/components/ui/**` shadcn BaseUI primitives, unchanged.

## Auth guard decision (Task 1 → later sign-in task)

The template's demo auth (iron-session + in-memory accounts) was deleted
with the demo surface, and there is no auth backend in this slice. The
dashboard layout therefore renders **unguarded** for now so the empty themed
shell is runnable; the root `beforeLoad → context.user` load and the layout
`redirect` guard are restored when web sign-in is wired to Better Auth (the
guard pattern itself is documented in the code comments in `__root.tsx` and
`dashboard.tsx`).

## Theme decision

One theme file: `src/styles/themes/spendsense.css` (all tweakcn themes
deleted; `theme.config.ts` lists only SpendSense as the default).

- Dark (primary): background `#09090b`, card/popover/sidebar `#121215`,
  secondary/muted `#18181b`, border/input `#27272a`, foreground `#fafafa`.
- Accents: primary emerald `#10b981`, ring mint `#34d399`, destructive rose
  `#f43f5e`; charts reuse emerald/mint/rose.
- Light: white surfaces, `#09090b` foreground, emerald primary, rose
  destructive, zinc borders.
- Font: Plus Jakarta Sans Variable (`@fontsource-variable/plus-jakarta-sans`)
  for sans; system mono/serif stacks. Money figures use the `tabular-nums`
  utility in pages (later dashboard tasks), not a global rule.

## Scripts added in Task 1

- `"test": "vitest run"` (+ `vitest` devDependency) with a placeholder
  passing test at `src/server/smoke.test.ts`. A dedicated
  `vitest.config.ts` (with the `@` alias) stops Vitest from loading the
  app's `vite.config.ts`, which printed a spurious React CJS
  `ReferenceError: module is not defined` trace while tests passed —
  forcing Node did not remove it, isolating the config did.
- `src/routeTree.gen.ts` is committed (and no longer gitignored) so
  `bun run typecheck` passes on a fresh clone without a prior build/dev run;
  regenerate it with `bun run build` whenever routes change.
- Lint script uses Bun (`bun run lint:deprecated`) instead of any root
  tooling.

## Driver (Task 2 spike: Cloudflare config, env accessor, push atomicity)

Local dev stack (`compose.yml`, mirroring `portofolio`; no MinIO/S3 —
this app has no object-storage need):

```bash
podman compose -f web/compose.yml up -d postgres   # db only, healthy in seconds
podman compose -f web/compose.yml down             # leave no strays when done
podman compose -f web/compose.yml --profile apps up -d  # + web service (Bun)
```

Proven locally on 2026-12-16 (podman 6.2.1 + podman-compose provider,
no Docker daemon on this machine):

- `postgres` (`docker.io/postgres:16-alpine`) reaches `healthy` via the
  `pg_isready` healthcheck.
- `getDb()` (node-postgres branch) runs `SELECT 1` against it:
  `driver=node-postgres rows=[{"one":1}]`.
- Atomic single-statement counter works on the `pg` path:
  `UPDATE spike_counter SET revision = revision + 5 … RETURNING revision`
  returned `5`. This is the statement shape Task 3's revision allocator
  uses.

Doc-sourced Neon/Drizzle facts (via ctx7, no Neon endpoint in this pass):

- `drizzle-orm/neon-http` (HTTP transport) supports single queries and
  **non-interactive** transactions only. Interactive, callback-style
  transactions require the WebSocket-based `neon-serverless` driver
  (`Pool`/`Client`) — Drizzle `connect-neon` docs and Neon's
  "choose-connection" / serverless-driver docs say this explicitly.
- A non-interactive multi-statement transaction over HTTP does exist:
  `db.batch()` runs all statements in one transaction with rollback on
  failure (Drizzle batch API), as does `@neondatabase/serverless`
  `sql.transaction([...])`. But the push flow is read → decide (LWW) →
  write, and the writes depend on read results, so they cannot be a
  prebuilt batch; `batch()` parity on the node-postgres `Db` variant is
  also not guaranteed, and Task 7 must not branch on driver outside
  `client.server.ts`.
- **Chosen push mode for Task 7+:** sequential idempotent statements in
  FK-safe order, revision block reserved first via one atomic
  `UPDATE … RETURNING`, balance recalculation last. A failed batch is
  safely re-pushable and converges through LWW idempotency. Interactive
  transactions on neon-http are rejected per the docs above.

Env access (`src/server/db/client.server.ts`, the only DB/env
construction point): `getServerEnv()` precedence is injected env >
`cloudflare:workers` bindings (dynamic import, caught where the module
does not exist) > `process.env`. On Workers this works because
`compatibility_date: 2026-12-16` enables `nodejs_compat` by default
(≥2026-08-04) and `nodejs_compat_populate_process_env` is default-on
for dates ≥2025-04-01, putting vars/secrets on `process.env` (Cloudflare
docs). Only `DATABASE_URL` is hard-required in the accessor (DB tasks
run before Google credentials exist); Task 4 validates the Google pair.

Plugin pin: `@cloudflare/vite-plugin` is pinned to `^1` (installed
1.72.2). v2.0.3 was tried first and the build fails with "Found
`wrangler.jsonc` but no `cloudflare.config.ts`. The Cloudflare Vite
plugin no longer reads Wrangler configuration files" (verified locally);
v1 reads `wrangler.jsonc` per the TanStack Start / Cloudflare framework
guides used for this wiring. Migrating to v2's `cloudflare.config.ts`
is a future decision, not Task 2 scope. `bun run build` emits
Workers output (`dist/server/index.js` default-exports the TanStack
Start handler, client assets under `dist/client/`); `nitro` was removed
and the Node `start` script replaced by `preview`/`deploy`/`cf-typegen`.

DEFERRED CHECKPOINTS (owner deferral, 2026-12-16 — deployment and Neon
provisioning postponed; config recorded, nothing deployed):

- Live Workers preview deploy + `/api/health` on Cloudflare — verify
  when the owner supplies Cloudflare credentials (Task 15 smoke).
- Live `neon-http` query against a real Neon endpoint — verify when
  the owner provisions Neon; until then the neon-http facts above are
  doc-sourced only.
- `vite dev` SSR runs inside workerd (Miniflare) under the Cloudflare
  plugin, so the `pg` TCP path serves bun scripts/tests against
  compose Postgres; dev-server DB access against local Postgres is not
  proven (Neon HTTP is the Workers path). Revisit if local dev needs it.
