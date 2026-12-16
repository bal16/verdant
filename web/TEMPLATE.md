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
  workflow stub. (Cloudflare wiring is a later task; the template's Nitro
  Vite plugin in `vite.config.ts` is kept as copied.)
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
