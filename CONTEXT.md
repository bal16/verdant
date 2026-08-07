# CONTEXT: SpendSense Domain & Architecture

## Ubiquitous Language & Concepts

### Wallet

An account or store of funds (e.g. Bank Account, E-Wallet, Cash) with an individual balance. Transactions are strictly assigned to a single Wallet.

### Transaction

A financial record representing an Income or Expense. Mutates the associated Wallet's balance.

### Base Currency

The default anchor currency (IDR) used for all internal SQLite database balance storage to eliminate precision loss.

### Budget

A spending limit set for a specific category over a defined time period (e.g., daily, weekly, monthly).

### Sync

The process of merging offline database states between devices using a Last-Write-Wins (LWW) conflict resolution algorithm.

## Design System Guidelines

### Visual Theme

- **Theme**: Dark Luxury (Obsidian & Emerald).
- **Surfaces**: Obsidian charcoal (`#09090b`, `#121215`, `#18181b`).
- **Accents**: Emerald (`#10b981`), Mint (`#34d399`), Rose for expenses (`#f43f5e`).

### Typography & Numerics

- **Font Stack**: Modern Fintech Sans (Plus Jakarta Sans / Outfit).
- **Tabular Numerics**: All currency values, totals, and numpad keys must use tabular figures (`tabular-nums` / fixed number widths) to ensure smooth alignment and eliminate layout jitter during balance animation.
- **Letter Spacing**: Tight tracking (`tracking-tight`) for display numbers and headlines.
