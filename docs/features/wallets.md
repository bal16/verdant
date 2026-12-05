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
- **Store:** `useWalletStore` (stores `wallets` and derived `totalBalance`).

## UI & Components

- **UnifiedBalanceCard (`components/dashboard/unified-balance-card.tsx`):** Combines total aggregated balance across all wallets with a horizontal scrollable list of interactive `WalletMiniChip` items. Tapping a chip filters Dashboard recent transactions by that wallet (tapping again clears the filter).
- **Wallet Picker:** Horizontal scrollable list of wallet chips inside `app/add-transaction.tsx` (selects `wallet_id`, and additionally `target_wallet_id` when transaction type is `transfer`).
- **Wallet Form:** Bottom sheet form accessible from **Settings → Manage Wallets** to create, edit, and safely delete wallets (blocks deletion if any transaction references the wallet as `wallet_id` or `target_wallet_id`). Initial balance input follows the active Display Currency and converts to whole IDR integers on save.

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (Wallet CRUD & Balance)

```mermaid
flowchart LR
    A[User UI] -->|Create/Edit/Delete Wallet| B[useWalletStore]
    A -->|Tap WalletMiniChip| C[Filter Dashboard Transactions]
    B --> D{wallet.service.ts}
    D -->|Delete Check| E{Has Transactions?}
    E -->|Yes| F[Block Delete + Show Error]
    E -->|No| G[(DB: Wallets + Tombstones)]
    D -->|Insert/Update| G
    G --> H[Recompute totalBalance]
    H --> I[Store Updates State]
    I --> J[UI Re-renders UnifiedBalanceCard]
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
    Store-->>UI: Render UnifiedBalanceCard & WalletMiniChips
```
