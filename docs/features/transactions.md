# Feature: Transactions & Categories

## Requirements & Overview

Record **income**, **expense**, and wallet-to-wallet **transfer** transactions. Organize income and expenses into customizable categories, view grouped transaction history sorted by `transaction_date`, and maintain atomic wallet balance accuracy.

## Database Schema

### `transactions`

- `id` (CUID2, PK)
- `wallet_id` (FK to `wallets.id`, `ON DELETE CASCADE`) — source wallet
- `target_wallet_id` (FK to `wallets.id`, nullable, `ON DELETE RESTRICT`) — destination wallet, required when `type = 'transfer'`, `null` otherwise
- `category_id` (FK to `categories.id`, nullable for `transfer`, `ON DELETE RESTRICT`)
- `amount` (INTEGER — positive whole **IDR**, validated `> 0`)
- `type` (`'income' | 'expense' | 'transfer'`)
- `notes` (TEXT, nullable)
- `transaction_date` (INTEGER — Unix timestamp)
- `synced_at` (INTEGER, nullable)
- `created_at` (INTEGER)
- `updated_at` (INTEGER)

### `categories`

- `id` (CUID2, PK)
- `name` (TEXT)
- `type` (`'income' | 'expense'`)
- `icon` (TEXT)
- `color` (TEXT)
- `created_at` (INTEGER)
- `updated_at` (INTEGER)

Default Categories (Onboarding Presets, 8 items localized by selected language):

| Type | English (`en`) | Indonesian (`id`) | Color |
| --- | --- | --- | --- |
| `expense` | Food & Drinks | Makanan & Minuman | red |
| `expense` | Transportation | Transportasi | blue |
| `expense` | Entertainment | Hiburan & Gaming | green |
| `expense` | Bills & Utilities | Tagihan & Pulsa | yellow |
| `expense` | Shopping | Belanja Harian | purple |
| `income` | Salary & Commissions | Gaji & Komisi | green |
| `income` | Investment | Investasi | pink |
| `income` | Others | Lain-lain | gray |

## Service & Store

- **Services:** `transaction.service.ts`, `ledger.service.ts`, `category.service.ts`
  - *Atomic Ledger Mutations:* Creating, updating, or deleting a transaction runs inside a single SQLite transaction that mutates `wallets.balance` via `ledger.service.ts`:
    - `income`: `+amount` on `wallet_id`
    - `expense`: `-amount` on `wallet_id`
    - `transfer`: `-amount` on `wallet_id`, `+amount` on `target_wallet_id` (validates `wallet_id !== target_wallet_id`)
  - *Tombstone Tracking:* Deleting a transaction (individually or via `deleteAllTransactions`) records deleted IDs in `tombstones` so LWW Local Sync propagates deletions cleanly.
  - *`deleteAllTransactions`:* Deletes all transactions, records tombstones, and resets every wallet's `balance` to its `initial_balance`.
  - *Cursor Pagination:* `getTransactions(limit, cursor, month, filters)` orders and paginates by `(transaction_date DESC, id DESC)` so pagination order matches `SectionList` date grouping (avoiding out-of-order or split date sections on backdated entries). Filters cover wallet (source or target), category, type, and explicit `dateFrom`/`dateTo` ranges; when a date range is active it replaces the month constraint.
- **Stores:** `useTransactionStore`, `useCategoryStore`

## UI & Components

- **Add/Edit Transaction Modal (`app/add-transaction.tsx`):** Modal screen (also triggered in Edit mode when tapping a `TransactionCard`) with a shared `SegmentedControl` for `Expense | Income | Transfer` (icon + soft tint per type), custom flat `Numpad`, bottom-sheet date field, category selector, wallet chip picker (source + target for `transfer`), and Delete action in Edit mode.
  - *Virtual Currency Input:* User types in the active `displayCurrency` (`IDR`/`USD`/`EUR`); the numpad replaces the `00` key with a decimal key for non-IDR currencies. On save, the value is reverse-converted to a whole IDR integer (`Math.round(displayAmount / exchangeRate)`). In Edit mode, the stored IDR amount is pre-filled in the active `displayCurrency`.
  - *WalletSelector:* Chips show name, balance, and a check icon on the selected wallet (balances obey `isBalanceHidden`). In transfer mode, a circular swap button exchanges source and target, and the source wallet is disabled in the target list.
  - *CategorySelector:* Shows all categories of the active type sorted by transaction frequency (reuse first), each with a check badge when selected; hidden for transfers.
  - *Date/Note row:* Human-readable localized date (Today/Yesterday/locale date) beside a flex-1 notes field.
- **TransactionCard:** A flat `ListRow` (no card-per-row border): title is the note or category name, subtitle adds non-duplicated information (category, origin wallet, or `from → to` route for transfers), and the amount is emerald/rose by direction or neutral while masked. Tapping opens Edit mode.
- **SectionList Grouping:** Groups transactions by `transaction_date` with i18n-localized relative headers (`Today` / `Hari ini`, `Yesterday` / `Kemarin`, or locale-formatted date). On the Transactions tab each section header also shows the day's signed net.
- **Transactions Tab Browsing (`app/(tabs)/transactions.tsx`):** Shared `MonthNavigator` header plus a labeled filter pill with the active filter count. `TransactionFilterSheet` uses radio lists for type/wallet/category and a bottom-sheet date-range picker. Text search is scoped to the active month/date-range period (notes, category, wallet names) and shows a result count with income/expense totals. A List/Calendar segmented toggle switches between the grouped list and `SpendCalendar`, which totals spending per day and filters the list to the tapped day.
  - *Decided search completeness/labels (2026-12-16, implementation pending — see [../todo/in-progress.md](../todo/in-progress.md)):* when a query is active, loading auto-completes the active period before filtering (instead of only the already-loaded first batch), and the scope label is dynamic — the month name in month mode, the actual date-range text in range mode — in both the result summary and the empty state.

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (Transaction Flow)

```mermaid
flowchart LR
    A[User opens Add/Edit Modal] --> B{Action?}
    B -->|Save| C[Validate & Reverse-Convert Currency to IDR]
    B -->|Delete| D[Confirm Delete]
    C --> E[useTransactionStore]
    D --> E
    E --> F[transaction.service.ts + ledger.service.ts]
    F -->|BEGIN TX: Mutate Record / Insert Tombstone| G[(DB: Transactions & Tombstones)]
    F -->|Update Source / Target Wallet Balance| H[(DB: Wallets)]
    G --> I[COMMIT]
    H --> I
    I --> J[Refresh Transaction, Wallet & Budget Stores]
    J --> K[Dismiss Modal & Re-render]
```

### Sequence Diagram (Add/Edit/Transfer Transaction)

```mermaid
sequenceDiagram
    participant UI as Add/Edit Transaction Modal
    participant Store as useTransactionStore
    participant Service as transaction.service.ts
    participant Ledger as ledger.service.ts
    participant DB as SQLite

    UI->>UI: Convert displayCurrency input to IDR integer
    UI->>Store: add/updateTransaction(data)
    Store->>Service: create/updateTransaction(data)
    Service->>DB: BEGIN TRANSACTION
    Service->>DB: INSERT/UPDATE transactions (with updated_at)
    Service->>Ledger: apply/revert wallet balance delta (source & optional target)
    Ledger->>DB: UPDATE wallets SET balance = ..., updated_at = ...
    Service->>DB: COMMIT
    Service-->>Store: return updated transaction
    Store->>Store: Refetch transactions & notify wallet/budget stores
    Store-->>UI: Dismiss modal & refresh UI
```
