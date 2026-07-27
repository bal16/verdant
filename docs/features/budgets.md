# Feature: Budgets

## Requirements & Overview
Set and monitor spending limits per category.

## Database Schema

### `budgets`
- `id` (UUID)
- `category_id` (FK to categories)
- `amount` (INTEGER, limit)
- `period` ('daily' | 'weekly' | 'monthly')
- `start_date` (INTEGER)
- `end_date` (INTEGER)
- `created_at` (INTEGER)

## Service & Store
- **Service:** `budget.service.ts`
- **Store:** `useBudgetStore`

## UI & Components
- **Budgets Screen (`app/(tabs)/budgets.tsx`)**: Lists budgets with progress bars.
- **BudgetCard**: Progress bar color-coded (Green <=50%, Yellow 51-79%, Red >=80%).

## Status & TODOs
*Tracked in [Kanban Board](../todo/)*
