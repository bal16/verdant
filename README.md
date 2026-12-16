# SpendSense

![Expo SDK 54](https://img.shields.io/badge/Expo-SDK_54-000000?style=flat-square&logo=expo&logoColor=white)
![React Native 0.81](https://img.shields.io/badge/React_Native-0.81-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)
![SQLite + Drizzle ORM](https://img.shields.io/badge/SQLite-Drizzle_ORM-003B57?style=flat-square&logo=sqlite&logoColor=white)
![Zustand 5](https://img.shields.io/badge/Zustand-5-44337A?style=flat-square)
![NativeWind 4](https://img.shields.io/badge/NativeWind-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![pnpm required](https://img.shields.io/badge/pnpm-required-F69220?style=flat-square&logo=pnpm&logoColor=white)
![Offline first](https://img.shields.io/badge/Offline-First-10B981?style=flat-square)
![License MIT](https://img.shields.io/badge/License-MIT-10B981?style=flat-square)

Offline-first personal finance tracker for Android and iOS. Wallets, transactions, budgets, and categories live in a local SQLite database on the device. There is no account requirement and no network dependency for core tracking; backup and restore use a local JSON sync file that the user controls.

## How it works

Three design choices shape most of the codebase, and they are worth knowing before reading the code:

1. **IDR integers are the storage format.** Every amount, balance, and budget limit is stored as a whole IDR integer, never as a float, so ledger arithmetic cannot accumulate rounding error. Display currencies (IDR, USD, EUR) are virtual: the UI converts amounts for presentation and form input, then converts back to IDR integers on save.
2. **Balance changes are atomic.** Creating, editing, or deleting a transaction moves the affected wallet balances inside one SQLite transaction (see `services/ledger.service.ts`). A transfer updates both wallets or neither.
3. **Local sync is explicit.** JSON export/import uses last-write-wins merging with tombstones for deletions, applied in foreign-key-safe order (`categories` → `wallets` → `budgets` → `transactions`), followed by a full wallet balance recalculation. Cloud sync is planned for v1.1 (see `docs/PRD.md`).

## Features

- **Wallets and transfers:** cash, bank, and e-wallet accounts with income, expense, and wallet-to-wallet transfer transactions. Deleting a wallet is blocked while transactions reference it, enforced both in the service layer and by `ON DELETE RESTRICT` foreign keys.
- **Dashboard:** total or per-wallet balance with a persisted hide/show preference, wallet filter chips, and the five most recent transactions for the selected filter.
- **Transactions tab:** month navigation, period-scoped text search that loads the full active month or date range before filtering, a spend calendar, and type/wallet/category/date-range filters.
- **Budgets:** per-category limits for daily, weekly, or monthly periods with a 10-segment progress meter and an uncapped spent percentage. Analytics lists the budgets overlapping the viewed month.
- **Analytics:** 8-week income/expense trend, expense donut with synchronized legend selection and drill-down, weekday spending totals, and a cashflow summary with month-over-month comparison.
- **App Lock:** biometrics-first unlock with a hashed 4-digit PIN stored in the device secure store, persisted cooldown after failed attempts, and re-lock when returning from the background.
- **Localization and themes:** English and Indonesian UI strings, Light/Dark/System themes, and virtual display currency conversion for the countries and currencies above.

## Tech stack

| Layer | Choice | Version |
| --- | --- | --- |
| Framework | Expo SDK with Expo Router (file-based routing) | SDK 54, Router 6 |
| UI runtime | React Native + React | RN 0.81, React 19 |
| Language | TypeScript (strict) | 5.9 |
| Database | expo-sqlite with Drizzle ORM migrations | SQLite driver 16, Drizzle 1.0 RC |
| State | Zustand stores, persisted preferences via AsyncStorage | 5 |
| Styling | NativeWind (Tailwind classes) with an Obsidian/Emerald theme | NativeWind 4, Tailwind 3 |
| Security | expo-local-authentication, expo-secure-store, expo-crypto | SDK 54 releases (~17 / ~15 / ~15) |
| Motion and sheets | Reanimated, Gesture Handler, Gorhom bottom sheet | Reanimated 4 |
| Localization | i18next + react-i18next (`en`, `id`) | i18next 26 |
| Base UI primitives | AniUI component set, installed per component and owned by this repo | see `components/ui/` |

## Getting started

This project uses `pnpm` exclusively. Do **not** use `npm` or `yarn`; `pnpm-lock.yaml` is the only lockfile.

```bash
pnpm install
```

Start Metro for a development build that is already installed on the device:

```bash
pnpm dev
```

To build and run the native app locally (first run generates the `android/` project through Expo prebuild):

```bash
pnpm android
```

The development workflow expects an Expo development client build on the device (`expo-dev-client` is a dependency). For EAS build profiles and deployment, see [DEPLOY.md](./DEPLOY.md).

## Scripts

All scripts are defined in `package.json`. The ones used daily:

| Script | Purpose |
| --- | --- |
| `pnpm dev` | Start Metro with cache cleared |
| `pnpm start` | Start Metro |
| `pnpm android` / `pnpm ios` / `pnpm web` | Build and run on a platform target |
| `pnpm db:generate` | Generate a Drizzle migration after a schema change in `db/schema.ts` |
| `pnpm lint` | ESLint via `expo lint` (React hooks and Expo rules) |
| `pnpm lint:biome` | Biome lint (correctness, suspicious, and style rule subset) |
| `pnpm format:check` | Verify formatting with Biome |
| `pnpm format` | Format the repository with Biome |

Before committing, all four checks must pass for the files you changed:

```bash
pnpm lint
pnpm lint:biome
pnpm format:check
pnpm exec tsc --noEmit
```

## Project structure

| Folder | Contents |
| --- | --- |
| `app/` | Expo Router routes and layouts only. A route segment is a file name. |
| `components/ui/` | AniUI primitives (the base design system). New primitives are installed with the AniUI CLI (`pnpm dlx @aniui/cli add <component>`), not hand-written. |
| `components/<feature>/` | Feature UI: `dashboard`, `transactions`, `analytics`, `budgets`, `wallets`, `onboarding`, `settings`, `app-lock`. |
| `hooks/` | Custom React hooks (`useX`). |
| `store/` | Zustand stores for global and persisted client state. |
| `services/` | Database and business operations. No UI. Functions are standalone named exports, for example `getWallets`, `createTransaction`. |
| `lib/` | Shared utilities with no database access: `cn`, formatters, logger, i18n config, event bus. |
| `db/` | Drizzle schema (`schema.ts`), client, Zod validation (`validation.ts`), and seeds. Generated migrations under `drizzle/` are committed together with schema changes and never edited by hand. |
| `docs/` | Product requirements, feature specifications, architecture notes, and progress trackers. |

## Documentation

- [CONTEXT.md](./CONTEXT.md): domain language and design system rules
- [docs/PRD.md](./docs/PRD.md): product requirements document, the canonical v1.0 scope and roadmap
- [docs/features/architecture.md](./docs/features/architecture.md): system architecture, SQLite data model, and storage boundaries
- [docs/features/](./docs/features/): feature specifications (architecture, wallets, transactions, budgets, dashboard and analytics, settings and sync)
- [docs/adr/0001-visual-theme-obsidian-emerald.md](./docs/adr/0001-visual-theme-obsidian-emerald.md): visual theme decision record
- [docs/todo/](./docs/todo/): project progress tracker (in progress, planned, completed)
- [DEPLOY.md](./DEPLOY.md): local EAS builds and deployment profiles

## Getting started with the code

1. Read `AGENTS.md` first. It defines naming conventions, folder placement rules, commit format (Conventional Commits), and the quality gates above.
2. Read `CONTEXT.md` for the domain vocabulary (wallet, transaction, base vs display currency) used consistently across code and docs.
3. Read `docs/features/architecture.md` before touching storage, sync, or migrations.
