# Feature: Wallets

## Requirements & Overview

Track money across multiple wallets (e.g., Cash, Bank Account, E-Wallet) with atomic balance updates across income, expense, and wallet-to-wallet transfer transactions.

## Database Schema

### `wallets`

- `id` (CUID2, PK)
- `name` (TEXT)
- `type` (`'cash' | 'bank' | 'e-wallet'`)
- `icon` (TEXT)
- `balance` (INTEGER — whole **IDR**, not cents)
- `initial_balance` (INTEGER — whole **IDR**, tracks the starting balance)
- `created_at` (INTEGER)
- `updated_at` (INTEGER)

Default Wallets (Onboarding Presets, localized by Step 1 language):
- `id`: Uang Tunai, Rekening Bank, E-Wallet
- `en`: Cash, Bank Account, E-Wallet

## Service & Store

- **Service:** `wallet.service.ts` (CRUD, safe deletion check) & `ledger.service.ts` (atomic balance mutations and balance recalculation).
  - *Balance Integrity:* `balance` is updated atomically inside SQLite transactions whenever transactions are created, edited, or deleted. After Local True Sync merges or Delete All Records, every wallet's `balance` is deterministically recalculated from `initial_balance + SUM(income) - SUM(expense) + SUM(transfer_in) - SUM(transfer_out)`.
- **Store:** `useWalletStore` (stores `wallets`, derived `totalBalance`, the privacy flag `isBalanceHidden`, plus editing/error state). *Decided 2026-12-16 (implementation pending):* `isBalanceHidden` becomes a persisted user preference across launches (initial default remains hidden); until that code lands it still resets to `true` on every launch. See [../todo/in-progress.md](../todo/in-progress.md).

## UI & Components

- **BalanceHeader (`components/dashboard/balance-header.tsx`):** A flat balance block (not a card) showing the aggregated `totalBalance` across all wallets, or the selected wallet's balance, with an eye toggle for balance hiding. Below it, a horizontal scrollable chip row starts with an **All wallets** chip, followed by one chip per wallet (icon, name, balance, check icon when selected). Tapping a wallet chip filters Dashboard recent transactions by that wallet; tapping the selected chip again (or All) clears the filter. A dashed **Manage Wallets** chip opens `/wallets`, and a fade gradient indicates horizontal scroll when chips overflow. Masked balances stay masked in chips, wallet lists, transaction rows, and analytics figures.
- **Wallet Picker:** Horizontal scrollable list of wallet chips inside `app/add-transaction.tsx` (selects `wallet_id`, and additionally `target_wallet_id` when transaction type is `transfer`, with a swap button between the two lists and the source wallet disabled in the target list). Chips show the wallet balance and a check icon on the selected wallet; balances follow the same `isBalanceHidden` masking rule.
- **Wallet Form:** `WalletSheet` bottom sheet inside the `/wallets` modal screen, reached from **Settings → Manage Wallets** or the Dashboard chip, to create, edit, and safely delete wallets (blocks deletion if any transaction references the wallet as `wallet_id` or `target_wallet_id`). Its header "New Wallet" action is a labeled button. Initial balance input follows the active Display Currency and converts to whole IDR integers on save; the balance field is read-only while editing.

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (Wallet CRUD & Balance)

```mermaid
flowchart LR
    A[User UI] -->|Create/Edit/Delete Wallet| B[useWalletStore]
    A -->|Tap wallet chip in BalanceHeader| C[Filter Dashboard Transactions]
    B --> D{wallet.service.ts}
    D -->|Delete Check| E{Has Transactions?}
    E -->|Yes| F[Block Delete + Show Error]
    E -->|No| G[(DB: Wallets + Tombstones)]
    D -->|Insert/Update| G
    G --> H[Recompute totalBalance]
    H --> I[Store Updates State]
    I --> J[UI Re-renders BalanceHeader]
```

### Sequence Diagram (Wallet Balance Fetch)

```mermaid
sequenceDiagram
    participant UI as Dashboard Screen
    participant Store as useWalletStore
    participant Service as wallet.service.ts
    participant DB as SQLite

    UI->>Store: fetchWallets()
    Store->>Service: getWallets()
    Service->>DB: SELECT * FROM wallets
    DB-->>Service: Return wallets data
    Service-->>Store: Return Wallets[]
    Store->>Store: Compute totalBalance & update state
    Store-->>UI: Render BalanceHeader & wallet chips
```
