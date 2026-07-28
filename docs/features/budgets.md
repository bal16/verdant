# Feature: Budgets

## Requirements & Overview

Set and monitor spending limits per category.

## Database Schema

### `budgets`

- `id` (CUID2)
- `category_id` (FK to categories)
- `amount` (INTEGER, limit)
- `period` ('daily' | 'weekly' | 'monthly')
- `start_date` (INTEGER)
- `end_date` (INTEGER)
- `created_at` (INTEGER)

## Service & Store

- **Service:** `budget.service.ts` (Calculates `totalSpent`, `percentage`, and `isOverBudget` dynamically via SQL JOINs with `Transactions` filtered by category and date ranges).
- **Store:** `useBudgetStore`

## UI & Components

- **Budgets Screen**: Lists budgets with progress bars. Located inside the **Analytics** tab (`app/(tabs)/analytics.tsx`) as a sub-segment.
- **BudgetCard**: Progress bar color-coded (Green <=50%, Yellow 51-79%, Red >=80%).
- **Budget Form:** Bottom sheet form accessible from the Budgets screen to create, edit, and delete budget configurations.

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (Budget Tracking)

```mermaid
flowchart LR
    A[User opens Budgets Tab] --> B[Fetch Budgets]
    B --> C{budget.service.ts}
    C -->|Select Budgets| D[(DB: Budgets)]
    C -->|LEFT JOIN| E[(DB: Transactions)]
    E --> F[Calculate SUM(expenses)]
    F --> G[Calculate Percentage]
    G --> H[Return array of IBudget]
    H --> I[Store Updates State]
    I --> J[Render BudgetCard Progress Bars]
```

### Sequence Diagram (Budget Calculation)

```mermaid
sequenceDiagram
    participant UI as Budgets Screen
    participant Store as useBudgetStore
    participant Service as budget.service.ts
    participant DB as SQLite

    UI->>Store: fetchBudgets()
    Store->>Service: getBudgets()
    Service->>DB: SELECT budgets LEFT JOIN transactions (expense, category, date_range)
    DB-->>Service: Return raw joined data
    Service->>Service: Map data & calc totalSpent, percentage, isOverBudget
    Service-->>Store: Return mapped Budgets[]
    Store->>Store: Update local state
    Store-->>UI: Render progress bars
```
