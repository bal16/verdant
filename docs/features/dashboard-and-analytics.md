# Feature: Dashboard & Analytics

## Requirements & Overview

Provide an at-a-glance financial summary on the Dashboard (aggregated balance, interactive wallet filter chips, recent transactions) and visual monthly expense analytics + budget monitoring on the Analytics tab.

## UI & Components

- **Dashboard (`app/(tabs)/dashboard.tsx`):**
  - **UnifiedBalanceCard:** Displays the aggregated `totalBalance` across all wallets at the top, separated by a subtle divider from a horizontal scrollable list of interactive `WalletMiniChip` items.
  - **WalletMiniChip:** Displays each wallet's icon, name, and balance. Tapping a chip filters the Dashboard's Recent Transactions list to that wallet; tapping again clears the filter (Wallet CRUD lives in **Settings → Manage Wallets**).
  - **Recent Transactions (`SectionList`):** Displays up to **5 most recent transactions** (respecting any active wallet chip filter), sorted and grouped by `transaction_date` (`Today` / `Yesterday` / localized date). Full paginated history lives in the dedicated **Transactions** tab (`app/(tabs)/transactions.tsx`).
- **Analytics (`app/(tabs)/analytics.tsx`):**
  - Split into two segments: **Charts / Spending** and **Budgets**.
  - **MonthPicker (`components/ui/date-picker.tsx`):** Unified modal picker (`pickMode="month"`) allowing users to jump directly to any month/year (replaces legacy prev/next arrow buttons).
  - **PieChart & Category Breakdown:** Aggregates strictly **`type = 'expense'`** transactions within the selected month/year (`income` and `transfer` transactions are excluded from spending totals and charts).

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (Dashboard & Analytics Flow)

```mermaid
flowchart LR
    A[User UI] -->|Opens Dashboard| B[Fetch Wallets & Recent Transactions]
    A -->|Taps WalletMiniChip| C[Toggle selectedWalletId Filter]
    A -->|Opens Analytics| D[Select Month/Year via MonthPicker]
    B --> E[useWalletStore & useTransactionStore]
    C --> E
    D --> F[useCategoryStore.setSelectedDate]
    E --> G[Render UnifiedBalanceCard & 5 Recent Transactions]
    F --> H[Query Expense Totals per Category]
    H --> I[Render PieChart & Expense CategoryCards]
```

### Sequence Diagram (Analytics Month Filtering)

```mermaid
sequenceDiagram
    participant UI as Analytics Screen
    participant Store as useCategoryStore
    participant Service as category.service.ts
    participant DB as SQLite

    UI->>UI: Pick Month/Year in MonthPicker (e.g. July 2026)
    UI->>Store: setSelectedDate(month, year)
    Store->>Store: Compute startDate & endDate for month
    Store->>Service: getExpenseCategories(startDate, endDate)
    Service->>DB: SELECT categories LEFT JOIN transactions (type='expense', transaction_date BETWEEN startDate AND endDate) WHERE categories.type='expense'
    DB-->>Service: Raw aggregated rows (SUM amount, COUNT id)
    Service-->>Store: Return mapped Categories[] with totalAmount
    Store->>Store: Update local state
    Store-->>UI: Render PieChart & CategoryCards
```
