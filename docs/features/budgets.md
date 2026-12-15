# Feature: Budgets

## Requirements & Overview

Set and monitor flexible spending limits per expense category over a `daily`, `weekly`, or `monthly` period.

## Database Schema

### `budgets`

- `id` (CUID2, PK)
- `category_id` (FK to `categories.id`, expense categories only)
- `amount` (INTEGER — whole **IDR** limit, not cents)
- `period` (`'daily' | 'weekly' | 'monthly'`)
- `start_date` (INTEGER — Unix timestamp)
- `end_date` (INTEGER — Unix timestamp)
- `created_at` (INTEGER)
- `updated_at` (INTEGER)

## Service & Store

- **Service:** `budget.service.ts`
  - Calculates `totalSpent`, `percentage`, and `isOverBudget` dynamically via SQL `LEFT JOIN` with `transactions` filtered strictly to `transactions.type = 'expense'`, matching `category_id`, and `transaction_date BETWEEN start_date AND end_date`. (`income` and `transfer` transactions are excluded.)
  - Deleting a budget records its ID in `tombstones` for Local True Sync consistency.
- **Store:** `useBudgetStore` (refreshed on screen focus, after transaction mutations, and after sync completion).

## UI & Components

- **Budgets View:** Lists budgets overlapping the viewed month with progress bars inside the **Analytics** tab (`app/(tabs)/analytics.tsx`) as the **Budgets** sub-segment; each card shows its own period range, and spent totals are computed over the budget's own period. Totals refresh after transaction create/update/delete and on `sync:completed`.
- **BudgetCard (`components/budgets/budget-card.tsx`):** Flat row (hairline separator, income/expense iconography without a tinted box) with a 10-segment meter instead of a single capped bar:
  - Segments 1–7 use the primary (emerald) token while under the limit.
  - Segments 8–10 use the `--warning` token (light/dark values in `global.css`), so the near-limit zone is visible before the budget is exhausted.
  - When `spent > limit` (`isOverBudget: true`), every filled segment turns rose/expenses-colored.
  - The percentage text is computed from `spent / limit` and is **not capped at 100%**, so over-budget states remain distinguishable; remaining vs. overage amount is rendered as localized text (`budget_remaining` / `budget_overbudget`).
- **Budget Form:** Bottom sheet form accessible from the Budgets view to create, edit, and delete budgets. Limit input accepts the active Display Currency and reverse-converts to a whole IDR integer on save.

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (Budget Tracking)

```mermaid
flowchart LR
    A[User opens Analytics -> Budgets Segment] --> B[Fetch Budgets]
    B --> C{budget.service.ts}
    C -->|Select Budgets| D[(DB: Budgets)]
    C -->|LEFT JOIN expense transactions in date range| E[(DB: Transactions)]
    E --> F[Calculate SUM(expense amount)]
    F --> G[Calculate percentage & isOverBudget]
    G --> H[Return array of IBudget]
    H --> I[useBudgetStore Updates State]
    I --> J[Render BudgetCard Progress Bars]
```

### Sequence Diagram (Budget Calculation)

```mermaid
sequenceDiagram
    participant UI as Budgets View
    participant Store as useBudgetStore
    participant Service as budget.service.ts
    participant DB as SQLite

    UI->>Store: fetchBudgets()
    Store->>Service: getBudgets()
    Service->>DB: SELECT budgets LEFT JOIN transactions (type='expense', category_id, start_date..end_date)
    DB-->>Service: Return raw joined data
    Service->>Service: Map data & calc totalSpent, percentage, isOverBudget
    Service-->>Store: Return mapped Budgets[]
    Store->>Store: Update local state
    Store-->>UI: Render color-coded BudgetCards
```
