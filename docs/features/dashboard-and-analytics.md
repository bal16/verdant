# Feature: Dashboard & Analytics

## Requirements & Overview

View balance overview, recent transactions, and spending trends.

## UI & Components

- **Dashboard (`app/(tabs)/dashboard.tsx`)**:
  - **BalanceCard**: Shows the Total Sum of all wallets.
  - **WalletCard**: Displays compact balance and navigates to Wallet Details on click.
  - **Transaction List**: Grouped by date (configurable grouping: day/month/year).
- **Analytics (`app/(tabs)/analytics.tsx`)**:
  - Includes a Month/Year picker to dynamically filter charts and totals.

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (Dashboard & Analytics Flow)

```mermaid
flowchart LR
    A[User UI] -->|Opens Dashboard| B[Fetch Wallets & Transactions]
    A -->|Opens Analytics| C[Fetch Categories & Filter by Date]
    B --> D[useWalletStore & useTransactionStore]
    C --> E[useCategoryStore]
    D --> F[Calculate Total Balance]
    E --> G[Calculate Category Totals]
    F --> H[Render BalanceCard & WalletCards]
    G --> I[Render PieChart & CategoryCards]
    D --> J[Render TransactionList]
```

### Sequence Diagram (Analytics Date Filtering)

```mermaid
sequenceDiagram
    participant UI as Analytics Screen
    participant Store as useCategoryStore
    participant Service as category.service.ts
    participant DB as SQLite

    UI->>UI: Select Month/Year (e.g. July 2026)
    UI->>Store: fetchCategories(month, year)
    Store->>Service: getCategoriesWithExpenses(startDate, endDate)
    Service->>DB: SELECT categories LEFT JOIN transactions (expense, date_range)
    DB-->>Service: raw joined data
    Service->>Service: Aggregate total per category
    Service-->>Store: Return mapped Categories[]
    Store->>Store: Update local state
    Store-->>UI: Render PieChart with new data
```
