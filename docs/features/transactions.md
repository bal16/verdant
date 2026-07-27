# Feature: Transactions & Categories

## Requirements & Overview
Record income and expense transactions. Organize spending into categories.

## Database Schema

### `transactions`
- `id` (UUID)
- `wallet_id` (FK to wallets, CASCADE)
- `category_id` (FK to categories, RESTRICT)
- `amount` (INTEGER)
- `type` ('income' | 'expense')
- `notes` (TEXT, nullable)
- `transaction_date` (INTEGER)
- `synced_at` (INTEGER, nullable)
- `created_at` (INTEGER)

### `categories`
- `id` (UUID)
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
- **Store:** `useTransactionStore`, `useCategoryStore`

## UI & Components
- **AddTransactionSheet:** Bottom sheet for creating transactions (amount, category, type). Uses custom `Numpad`.
- **TransactionCard:** Displays transaction details on lists.

## Status & TODOs
*Tracked in [Kanban Board](../todo/)*
