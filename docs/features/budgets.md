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

- **Budgets View:** Lists active budgets with progress bars inside the **Analytics** tab (`app/(tabs)/analytics.tsx`) as the **Budgets** sub-segment.
- **BudgetCard:** Color-coded progress bar using canonical thresholds:
  - **Green:** `<= 50%`
  - **Yellow:** `51% – 79%`
  - **Red:** `>= 80%` (displays over-budget warning when `> 100%`, `isOverBudget: true`)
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
