# Feature: Transactions & Categories

## Requirements & Overview

Record income and expense transactions. Organize spending into categories.

## Database Schema

### `transactions`

- `id` (CUID2)
- `wallet_id` (FK to wallets, CASCADE)
- `category_id` (FK to categories, RESTRICT)
- `amount` (INTEGER)
- `type` ('income' | 'expense')
- `notes` (TEXT, nullable)
- `transaction_date` (INTEGER)
- `synced_at` (INTEGER, nullable)
- `created_at` (INTEGER)

### `categories`

- `id` (CUID2)
- `name` (TEXT)
- `type` ('income' | 'expense')
- `icon` (TEXT)
- `color` (TEXT)
- `created_at` (INTEGER)

Default Categories (Seeded):

- Makanan & Minuman (expense, red)
- Transportasi (expense, blue)
- Hiburan & Gaming (expense, green)
- Tagihan & Pulsa (expense, yellow)
- Belanja Harian (expense, purple)
- Gaji & Komisi (income, green)
- Investasi (income, pink)
- Lain-lain (income, gray)

## Service & Store

- **Service:** `transaction.service.ts`, `category.service.ts`
  - *Note: `transaction.service.ts` is responsible for keeping `wallets.balance` synchronized during transaction mutations (create/update/delete).*
  - Includes a `deleteAllTransactions` function that resets wallets to their `initial_balance`.
- **Store:** `useTransactionStore`, `useCategoryStore`

## UI & Components

- **TransactionSheet:** Bottom sheet for creating and editing transactions (amount, category, wallet picker, type). Uses custom `Numpad`. Includes a "Delete" button in the header during Edit mode. Uses `BottomSheetScrollView` to prevent gesture conflicts.
- **TransactionCard:** Displays transaction details on lists. Click to open the `TransactionSheet` in Edit mode.

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (Transaction Flow)

```mermaid
flowchart LR
    A[User opens TransactionSheet] --> B{Action?}
    B -->|Save| C[Validate Input]
    B -->|Delete| D[Confirm Delete]
    C --> E[useTransactionStore]
    D --> E
    E --> F[transaction.service.ts]
    F -->|Insert/Update/Delete| G[(DB: Transactions)]
    F -->|Update Balance| H[(DB: Wallets)]
    G --> I[Return Success]
    H --> I
    I --> J[Store Updates State]
    J --> K[UI Re-renders]
```

### Sequence Diagram (Add/Edit Transaction)

```mermaid
sequenceDiagram
    participant UI as TransactionSheet
    participant Store as useTransactionStore
    participant Service as transaction.service.ts
    participant DB as SQLite

    UI->>Store: add/updateTransaction(data)
    Store->>Service: db CRUD operation
    Service->>DB: BEGIN TRANSACTION
    Service->>DB: INSERT/UPDATE transactions
    Service->>DB: UPDATE wallets (sync balance)
    DB-->>Service: COMMIT
    Service-->>Store: return updated transaction
    Store->>Store: Update local state
    Store-->>UI: Close sheet & refresh
```
