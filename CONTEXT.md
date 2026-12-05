# CONTEXT: SpendSense Domain & Architecture

## Ubiquitous Language & Concepts

### Wallet

An account or store of funds (e.g., Cash, Bank Account, E-Wallet) with an `initial_balance` and a denormalized current `balance` (stored as IDR integers). Every transaction references a source Wallet, and `transfer` transactions additionally reference a target Wallet (`target_wallet_id`).

### Transaction

A financial record representing an **Income**, **Expense**, or **Transfer** between wallets. Mutates the associated Wallet balance(s) atomically inside a SQLite transaction:

- `income`: adds `amount` to `wallet_id`
- `expense`: subtracts `amount` from `wallet_id`
- `transfer`: subtracts `amount` from `wallet_id` and adds `amount` to `target_wallet_id`

### Base Currency vs Display Currency

- **Base Currency:** Permanently **IDR** stored as whole **IDR integers** (not cents/decimals) for all internal SQLite `amount`, `balance`, and `initial_balance` columns to eliminate floating-point precision loss.
- **Display Currency:** User-selectable presentation currency (`IDR`, `USD`, `EUR`) powered by Virtual Conversion (`exchangeRate` fetched from Frankfurter API). User inputs in forms (Add/Edit Transaction, Onboarding initial balance) follow the active Display Currency and are reverse-converted to IDR integers (`Math.round(input / exchangeRate)`) upon saving.

### Budget

A spending limit set for a specific expense category over a flexible time period (`daily`, `weekly`, or `monthly`). Progress dynamically aggregates only `expense` transactions (excluding `income` and `transfer`).

### Local Sync (True Sync)

The process of exporting/importing and merging offline SQLite states between devices using JSON files, Last-Write-Wins (LWW) conflict resolution via `updated_at`, two-way `tombstones` synchronization for deletions, and atomic post-merge `wallets.balance` recalculation from `initial_balance` + merged transactions.

## Design System Guidelines

### Visual Theme

- **Theme Modes:** Supports **Dark**, **Light**, and **System** appearance via `ThemeProvider` (persisted in `useSettingsStore.theme`), with **Dark Luxury (Obsidian & Emerald)** as the signature brand baseline (see `docs/adr/0001-visual-theme-obsidian-emerald.md`).
- **Dark Mode Surfaces:** Obsidian charcoal (`#09090b`, `#121215`, `#18181b`).
- **Light Mode Surfaces:** Clean neutral high-contrast light surfaces defined via semantic CSS variables in `global.css` (`bg-background`, `bg-card`, `text-foreground`, `border-border`).
- **Accents:** Emerald (`#10b981`), Mint (`#34d399`) for income/primary actions, Rose (`#f43f5e`) for expenses.

### Typography & Numerics

- **Font Stack:** Modern Fintech Sans (Plus Jakarta Sans / Outfit).
- **Tabular Numerics:** All currency values, totals, and numpad keys must use tabular figures (`tabular-nums` / fixed number widths) to ensure smooth alignment and eliminate layout jitter during balance animation.
- **Letter Spacing:** Tight tracking (`tracking-tight`) for display numbers and headlines.
