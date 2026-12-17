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
- **Pull cursor contract (Task 9; amended by review fixes C1/I-1/R1):**
  pushes register their revision block `open` atomically with the
  counter advance (`sync_revision_blocks`), heartbeat it with the
  DATABASE clock (`sql\`now()\``) once per planned item and before
  recalculation, and finish it in a `finally`. Pull uses
  getSyncPull (5-attempt bounded revalidation loop): sample the
  counter head H0 first, then read the barrier and head H1, take a
  single-statement UNION ALL snapshot, re-read the barrier and
  head H2, and accept the page only if H0 = H1 = H2 and both
  barrier reads still match exactly. (Equal heads prove zero
  allocations in the window because the counter is monotonic;
  H1/H2 alone cannot see a block that allocates and finishes
  between the barrier read and H1.) Rows at/above the smallest
  fresh open block are withheld; finished-block gaps and
  heartbeat-stale blocks (TTL 120s, judged in SQL via now(), on
  both sides) are not barriers. On exhaustion pull returns an
  empty page with the caller's cursor unchanged and
  `hasMore=true`. Accepted residual:
  a live push paused >TTL between heartbeats loses its barrier —
  approximated away on Workers, real for self-hosted/long-pause
  runtimes; lease fencing is the documented future hardening.

Env access (`src/server/db/client.server.ts`, the only DB/env
construction point): `getServerEnv()` precedence is injected env >
`cloudflare:workers` bindings (dynamic import, caught where the module
does not exist) > `process.env`. On Workers this works because
`compatibility_date: 2026-12-15` (lowered in Task 4 — see §Auth)
enables `nodejs_compat` by default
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
  (Superseded by §Local dev below: workerd dev access proven unreliable,
  Node-host dev mode added.)

### Local dev SSR modes (workerd vs Node/Bun host)

Symptom (owner's real browser Google sign-in click, local dev): the request
hangs and workerd reports "Workers runtime canceled ... code had hung";
repeated `POST /api/auth/sign-in/social` calls in workerd dev intermittently
hang the same way, while the first request usually passes.

Root cause (one line): locally the SSR code runs in workerd/Miniflare and
`client.server.ts` reuses a cached node-postgres `Pool` across requests,
whose TCP sockets do not survive Miniflare request boundaries reliably.
(The official Cloudflare pattern is a new `Client` per request via
Hyperdrive, which owns pooling; production here uses the `neon-http`
branch and never creates a `Pool`, so production is unaffected.)

Fix (dev only): `bun run dev:node` sets `SPENDSENSE_DEV_NODE=1`, and
`vite.config.ts` then omits the Cloudflare plugin for `vite dev` only —
SSR runs in the Node/Bun host process, where the local `pg` Pool works
normally against compose Postgres. **Use `bun run dev:node` for local
browser development and consent E2E.** `bun run dev` is retained for
workerd-parity checks, with the known local `pg` limitation above.
`vite build` always keeps the Cloudflare plugin (env or not), so Workers
build/deploy output is unchanged.

## Auth (Task 4: Better Auth, Google, invite allowlist)

Installed `better-auth@1.7.30` (Bun). Sources (ctx7, libraryId
`/better-auth/better-auth`): "TanStack Start server route handler
Drizzle adapter pg databaseHooks user create Google social provider
additionalFields role"; "databaseHooks user create before after hook
signature throw APIError additionalFields user role input false
defaultValue session cookie cache customSession getSession
api.getSession headers"; "databaseHooks user create after hook
signature return data Google signInSocial callback redirectUri
installation generate drizzle schema CLI npx better-auth generate";
plus a CLI follow-up ("better-auth CLI install @better-auth/cli
generate command version 1.7 drizzle adapter output file
non-interactive flags") which identified the successor CLI package
as `auth` (`auth@1.7.30`, matching the library version; the old
`@better-auth/cli` 1.4.22 is deprecated). Signatures were also
verified in the installed 1.7.30 type declarations
(`@better-auth/core` init-options `databaseHooks`, drizzle adapter
`schema[model]` lookup, `better-call` `APIError('FORBIDDEN')`).

Schema CLI diff (`bunx auth@latest generate --config <temp auth.ts>
--output <temp> -y` against a throwaway config using the real
`schema.ts` tables + the `role` additionalField; diffed auth tables
only):

- `role`: generated as enum-typed text (`enum: ['user','admin']`),
  nullable, default `'user'`. Adopted the enum typing; kept our
  stricter `.notNull()` (adapter always writes the JS-layer
  defaultValue, and the DB default is a backstop).
- `session.updated_at`: generated omits `.defaultNow()` (adapter
  supplies timestamps). Kept ours — stricter, harmless.
- Index names: generated `session_userId_idx`/`account_userId_idx`
  vs ours `session_user_id_idx`/`account_user_id_idx` (cosmetic;
  kept snake_case).
- Generated `relations()` exports were added to `schema.ts`
  (`userRelations`, `sessionRelations`, `accountRelations`) so the
  adapter resolves relation keys from the same schema object.
- Everything else matched. The single `0000` migration was
  squash-regenerated (`0000_minor_blazing_skull`) and re-applied to
  a fresh local DB (no real users existed).

Implementation notes:

- `createAuth(config, db?)` in `src/server/auth/auth.server.ts`
  never reads env; config comes from `getServerEnv()` (now also
  returning `betterAuthSecret`). Missing Google pair / secret /
  baseURL throw naming the variable. Drizzle adapter `provider:
  'pg'`, schema keyed by model name; `transaction` left off (adapter
  default) because neon-http has no interactive transactions.
- Invite gate is `databaseHooks.user.create`: `before` rejects with
  `APIError('FORBIDDEN', 'This email is not invited yet.')` unless
  `findRedeemableInvite` finds an unredeemed invite; `after` redeems
  exactly once (`redeemInvite`, atomic IS NULL guard) and promotes
  `ADMIN_EMAIL` (case-insensitive) to `role='admin'` via a DB update.
- `role` additionalField: `{type: ['user','admin'], required:false,
  defaultValue:'user', input:false}` per docs. Session cookie
  defaults unchanged (no overrides).
- Endpoints in 1.7.30: there is **no** `GET /sign-in/google` (404);
  the flow is `POST /api/auth/sign-in/social {provider:'google'}`
  → 200 with a `Location` header / `url` to follow. The route file
  mounts GET+POST delegation to `auth.handler` per the TanStack
  docs either way.
- `scripts/seed-admin.ts` (`bun run seed:admin`) inserts the
  `ADMIN_EMAIL` invite with `createdBy:'seed'` idempotently; the
  email value is never printed. Verified twice against local
  Postgres (still one row).

Workerd bundle-load proof (Task 2 carryover, discharge): `vite dev`
(SSR in workerd/Miniflare) with the static `pg` import in the bundle
served `/api/health` 200, `/api/auth/get-session` 200 (`null`
session), and repeated `POST /api/auth/sign-in/social` attempts
returning a well-formed Google redirect (host `accounts.google.com`,
`client_id` matching env presence, `redirect_uri` path
`/api/auth/callback/google` with origin matching `BETTER_AUTH_URL`;
verified with boolean-only probes, no env values printed). Module
init does **not** throw in workerd, so no dynamic-import switch was
made. Two caveats: (1) the committed `compatibility_date:
2026-12-16` exceeded the bundled workerd's maximum (2026-12-15) and
blocked Miniflare startup outright — lowered to `2026-12-15` in
`wrangler.jsonc` (all `nodejs_compat` thresholds unchanged);
(2) one of three sign-in POST attempts hung until workerd canceled
it — `pg` TCP pooling from Miniflare to localhost Postgres is
intermittently unreliable locally; production Workers use the
neon-http branch and are unaffected.

DEFERRED CHECKPOINT (real Google consent E2E): owner credentials are
present in `web/.env` and the HTTP probe above passes, but no consent
was completed in Task 4 (no clicks/credentials by the agent; a Brave
tab was activated on the Google sign-in page during the task run).
To finish: start `bun run dev` (port 3000), trigger sign-in from the
app origin (`POST /api/auth/sign-in/social` with
`{provider:'google', callbackURL:'/'}` — the Task 5 Google button
does exactly this), complete consent as the seeded `ADMIN_EMAIL`
account, then confirm `GET /api/auth/get-session` returns the user
with the admin role and the invite shows redeemed; repeat with a
non-invited Google account and confirm rejection (no `user` row).
Local outcome: both paths were exercised during Task 5 (owner
admin signed in locally; a non-invited account was rejected with
`?error=EMAIL_NOT_INVITED`). Production consent remains part of
the deployment smoke below.

## Production deployment — Cloudflare Dashboard Git (owner decision 2026-12-17)

Chosen over GitHub Actions: Workers Builds git integration
(dashboard connection to the GitHub repository) runs the build on
push, so no Cloudflare API token is managed by hand. Deployment
itself is still deferred until the owner returns; this section is
the recorded recipe, config was already in place since Task 2
(`wrangler.jsonc`, name `spendsense-web`, plugin v1). Nothing was
deployed when this was written.

1. Merge `feat/cloud-sync-dashboard` to `main` and push (Workers
   Builds defaults the production branch to the repository default
   branch; change it only via Settings > Build > Branch control).
2. In the Cloudflare dashboard, connect `bal16/spendsense` to a
   Workers project named `spendsense-web` (matching
   `wrangler.jsonc`). Configure:
   - Build command: `cd web && bun install --frozen-lockfile && bun run db:migrate && bun run build`
     (confirm Bun exists in the build image on the first build log;
     pin/adjust there if the image lacks it, rather than changing
     the app toolchain — local development stays Bun-only).
   - Deploy command: `cd web && bunx wrangler deploy`
   - Preview command (only if preview builds are enabled):
     `cd web && bunx wrangler preview` — previews must use a
     separate Neon branch database and their own `BETTER_AUTH_URL`
     via the preview environment variables, never the production
     database/secrets.
3. Build-time environment (Workers Builds settings, secret):
   `DATABASE_URL` = the Neon **direct** (non-pooled) connection
   string, used only by `db:migrate` during the build. This is
   separate from the runtime secret below.
4. Runtime Worker secrets (Worker Settings > Variables and
   Secrets, or `wrangler secret put` from a trusted machine):
   `DATABASE_URL` (Neon runtime/pooled string; the `neon.tech`
   hostname selects the `neon-http` driver), `BETTER_AUTH_SECRET`
   (fresh production value — never reuse the local `web/.env`
   dev secret), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
   Plain vars: `BETTER_AUTH_URL` (the deployed origin) and
   `ADMIN_EMAIL` (until the first production admin signup).
5. Google Cloud Console: add the production redirect URI
   `https://<BETTER_AUTH_URL origin>/api/auth/callback/google`
   to the existing OAuth Web client (keep the localhost one).
6. Seed the production invite before first sign-in
   (`DATABASE_URL=<neon direct> ADMIN_EMAIL=<owner> bun run --cwd web seed:admin`
   from a trusted machine), then sign in at the production URL as
   that account: expect `/dashboard/overview`, `role=admin`, and
   the invite redeemed. Smoke `/api/health` before/with the login.
7. Rollback is via the dashboard's Deployments/versions UI
   (redeploy a previous Worker version); database migrations are
   additive-only by the squash-never-edit rule, so code rollback
   does not need a schema down-migration for v1 shapes.

## MCP server (implemented locally, not deployed)

AI-client access over the Model Context Protocol lives in the same Worker and
database as the dashboard: `POST/GET /api/mcp` (`src/routes/api/mcp.ts`, a
plain server route like `/api/sync/*`). **Status: implemented and verified
locally against compose Postgres; not deployed** (deployment is deferred with
the rest of the Worker, and this adds no binding). The mobile app is untouched.

### SDK pin, Context7 sources, and transport

- `@modelcontextprotocol/sdk` is pinned **exactly `1.32.2`** (no range).
  Protocol code was written from Context7 docs, never from memory. Sources
  recorded across the MCP tasks:
  - `/modelcontextprotocol/typescript-sdk` (v1.32.2) — queries covering
    `StreamableHTTPServerTransport` stateless mode (`sessionIdGenerator:
    undefined`, `handleRequest` per request) and `McpServer.registerTool`
    with a Zod `inputSchema` (the SDK derives the advertised JSON Schema,
    validates arguments, and returns `isError` results).
  - `/drizzle-team/drizzle-orm-docs` — the four MCP tables (composite
    primary key, unique index, FK `on delete` actions) and the atomic
    statements behind them (`insert … onConflictDoUpdate` with a composite
    target, `update … set <sql> … returning`).
  - `/colinhacks/zod` — `z.iso.datetime({ offset: true })` for
    `transactionDateISO`: accepts `Z`/`+HH:MM` offsets, rejects date-only and
    basic offsets, and takes a custom error message.
  - `/websites/tanstack_start` — `createServerFn` validator/handler shape for
    the Settings → API Tokens server functions.
- **Stateless transport:** no MCP session id and no Durable Object/KV. Each
  request builds a fresh `McpServer` + `WebStandardStreamableHTTPServerTransport`
  pair with `enableJsonResponse: true` (JSON, not SSE), and no state survives
  between requests. Server state is only Postgres: tokens, drafts, audit rows
  and rate-limit counters (`mcp_tokens`, `mcp_drafts`, `mcp_audit`,
  `mcp_rate_limits`, one additive migration).

### Auth model

- Personal access tokens: `Authorization: Bearer sss_…`, 32 random bytes
  base64url. The database stores only the SHA-256 hex hash plus the last four
  characters; the plaintext is shown once at creation and can never be
  recovered.
- Scopes `read` and `read_write`: read tools accept either; the write tools
  require `read_write`. Every request resolves `{userId, tokenId, scope}` from
  the token, and `userId` never comes from tool input.
- Missing, malformed, unknown, expired or revoked tokens all get one generic
  `401` with a `WWW-Authenticate: Bearer` challenge (no existence hint). An
  insufficient scope is a tool error: `Permission denied: <tool> requires
  more scope.`
- Tokens are managed at Settings → API Tokens: list (name, scope, created,
  expires, last used, status), create (name, scope, expiry 1 year / 30 days /
  never), revoke (soft `revokedAt`). At most 10 active tokens per user.

### Tool surface

All amounts are IDR integers; `timeZone` defaults to `Asia/Jakarta` (IANA,
overridable per call).

| Tool                    | Scope      | Purpose                                                                           |
| ----------------------- | ---------- | --------------------------------------------------------------------------------- |
| `get_overview`          | read       | Total balance, wallets, current/previous cashflow                                 |
| `list_transactions`     | read       | Filtered transactions (month, date range, wallet, category, type, search, paging) |
| `get_analytics`         | read       | 8-week trend, weekday totals, cashflow, category breakdown                        |
| `list_budgets_progress` | read       | Budget progress with under/near/over status                                       |
| `list_wallets`          | read       | Wallet id, name, type, icon, balance                                              |
| `list_categories`       | read       | Category id, name, type, icon, color                                              |
| `propose_transaction`   | read_write | Validate and park a draft; returns `draftId`, `transactionId`, `expiresAt`        |
| `confirm_transaction`   | read_write | Claim the draft and post it through the sync push                                 |

`contract-parity.test.ts` pins that every `propose_transaction` field has a
declared counterpart in the sync transaction contract (`amountIdr` → `amount`,
optional `categoryId`/`targetWalletId`/`notes` → the nullable-optional sync
fields, `transactionDateISO` → the parsed `transactionDate` instant).

### Rate limit and audit

- Fixed one-minute window per token, 60 requests, counted by one atomic
  Postgres upsert (window start is the request clock's minute,
  `date_trunc('minute', now)` over the caller-supplied timestamp, not the
  database clock). The 61st request gets `429` with `Retry-After` set to the
  next minute boundary.
- One audit row per `tools/call`, metadata only: tool name, status, returned
  content-block count and an error class (`UnknownTool`, `JsonRpcError`,
  `ToolError`, `NoResponse`). Never amounts, notes, emails or token material.
  Audit is best-effort: an audit write failure is logged as a fixed string and
  never masks the tool response.

### Two-phase write and confirm recovery

- `propose_transaction` mirrors the mobile domain rules (transfer target
  required and distinct, category required for income/expense and matching its
  type, positive integer IDR), checks wallet/category ownership, and stores a
  validated payload plus a pre-generated transaction id in `mcp_drafts`
  (10-minute TTL, single use, bound to user + token). No money moves yet.
- `confirm_transaction` claims the draft with one conditional UPDATE
  (`id + userId + tokenId + unconsumed + unexpired`), so concurrent confirms
  serialize in Postgres and exactly one wins. It then applies a one-row sync
  payload with `deviceId: mcp:<tokenId>` through `applySyncPush`, so the
  transaction is pull-visible to mobile on its next sync cycle and balances go
  through the same recalculation as any push.
- On a failed push the fixed transaction id is probed: row exists →
  recalculate balances and report `recovered: true`; missing → release the
  claim and return a retryable error; the recovery recalculation itself fails →
  release the claim and return a distinct "transaction saved but balance
  recalculation failed" retry message. The id is fixed and the push is an
  upsert, so a retry can never duplicate the transaction.
- Expired, already-used and foreign drafts share one generic message (no
  ownership oracle). Tool errors name only the invalid field, never the
  rejected financial value.

### Server URL and privacy

- The endpoint is same-origin with the dashboard, so there is no separate MCP
  URL setting inside the web app: an MCP client is configured with the
  dashboard origin + `/api/mcp` (`http://localhost:3000/api/mcp` locally) and
  the Bearer token. The mobile app's Cloud Sync card keeps its own server URL
  at runtime for the sync API; MCP clients point at that same origin.
- The create-token dialog warns that data queried through MCP is read by the
  user's AI client. Application logs stay metadata-only.

DEFERRED CHECKPOINT: live MCP calls from a real client (Claude Code/Cursor)
against a deployed Worker, and production Google consent, wait for the owner's
deployment credentials; the local protocol/route tests cover initialize,
`tools/list` and `tools/call` without a live deployment.
