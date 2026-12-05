# SpendSense

Fast, offline-first, privacy-focused personal finance tracker built with Expo (React Native), Drizzle ORM + SQLite, Zustand, and NativeWind.

## Tech Stack

- **Framework:** Expo SDK 54 / React Native 0.81 / Expo Router v6
- **Database:** `expo-sqlite` v16 + Drizzle ORM
- **State:** Zustand v5 (+ AsyncStorage persistence)
- **Styling:** NativeWind v4 (Obsidian & Emerald Dark Luxury + Light/Dark/System themes)
- **Security:** `expo-local-authentication` + `expo-secure-store` + `expo-crypto`
- **Localization:** `i18next` + `react-i18next` (`en`, `id`)

## Getting Started

> **Package Manager:** This project uses `pnpm` exclusively. Do **not** use `npm` or `yarn`.

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Start the development server:

   ```bash
   pnpm dev
   ```

3. Quality checks (see `package.json` for all available scripts):

   ```bash
   npx tsc --noEmit
   pnpm lint
   pnpm format:check
   ```

For Android local EAS builds and deployment profiles, see [DEPLOY.md](./DEPLOY.md).

## Documentation Map

- [CONTEXT.md](./CONTEXT.md) — Domain ubiquitous language and design system rules
- [docs/PRD.md](./docs/PRD.md) — Product Requirements Document (canonical v1.0 & roadmap source of truth)
- [docs/features/architecture.md](./docs/features/architecture.md) — System architecture, SQLite ERD, and storage boundaries
- [docs/features/](./docs/features/) — Feature specifications (wallets, transactions, budgets, dashboard & analytics, settings & sync)
- [docs/adr/0001-visual-theme-obsidian-emerald.md](./docs/adr/0001-visual-theme-obsidian-emerald.md) — Visual theme ADR
- [docs/todo/](./docs/todo/) — Project progress tracker
