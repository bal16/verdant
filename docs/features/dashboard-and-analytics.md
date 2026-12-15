# Feature: Dashboard & Analytics

## Requirements & Overview

Provide an at-a-glance financial summary on the Dashboard (aggregated balance with a privacy toggle, interactive wallet filter chips, recent transactions) and visual monthly analytics — cashflow summary, expense trends, weekday spending, category breakdown — plus budget monitoring on the Analytics tab.

## UI & Components

- **Dashboard (`app/(tabs)/dashboard.tsx`):**
  - **BalanceHeader (`components/dashboard/balance-header.tsx`):** A flat balance block on the page background. It shows the aggregated `totalBalance` across all wallets — or the selected wallet's balance — with an eye toggle for `useWalletStore.isBalanceHidden` (hidden by default; masked balances apply consistently to the hero number, wallet chips, transaction rows, and other balance surfaces). Below the number, a horizontal scrollable chip row starts with an explicit **All wallets** chip, then one chip per wallet (icon, name, balance, check icon when selected), and finally a dashed **Manage Wallets** chip. A fade gradient marks rightward scrollability when the chips overflow.
  - **Wallet filter chips:** Tapping a wallet chip filters the Dashboard's Recent Transactions list to that wallet; tapping the selected chip again (or the All chip) clears the filter. Wallet CRUD lives on the `/wallets` screen reached from **Settings → Manage Wallets** or the Dashboard chip.
  - **Recent Transactions (`SectionList`):** Displays up to **5 most recent transactions** (respecting any active wallet chip filter), sorted and grouped by `transaction_date` (`Today` / `Yesterday` / localized date) and rendered as flat `ListRow` rows (`components/dashboard/transaction-card.tsx`). Full paginated history lives in the dedicated **Transactions** tab (`app/(tabs)/transactions.tsx`).
- **Analytics (`app/(tabs)/analytics.tsx`):**
  - Split into two segments: **Trends** and **Budgets** (`Tabs`).
  - **MonthNavigator (`components/shared/month-navigator.tsx`):** Shared month header used by Analytics and Transactions. Chevrons shift the month; the center field (`flex-1 min-w-0`, truncating instead of overflowing) opens the bottom-sheet month picker (`DateField`/`DateFieldSheet` over the shared calendar grid) so users can jump directly to any month/year. The legacy centered `MonthPicker` modal is no longer used by these screens.
  - **TrendChart (`components/analytics/trend-chart.tsx`):** Weekly income and expense buckets for the eight weeks ending at the selected month end, compared with the previous eight weeks. This is the shipped trend view; the former separate 6-month calendar-trend item was closed on 2026-12-16 as superseded by this chart plus `WeekdayChart`.
  - **Cashflow summary:** Income, expense, and net cashflow for the selected month (masked while balances are hidden), each with a month-over-month percentage change when a previous-month comparison exists.
  - **PieChart & Category Breakdown:** Aggregates strictly **`type = 'expense'`** transactions within the selected month/year (`income` and `transfer` transactions are excluded from spending totals and charts). Donut segments and legend rows share one selected-category state; the donut center shows the selected category total (or total spent), legend rows show transaction count and share percent, and tapping the already-selected row drills down to Transactions filtered by that category and month.
  - **WeekdayChart (`components/analytics/weekday-chart.tsx`):** Expense totals per weekday (Monday first) for the selected month, highlighting the busiest day.

## Status & TODOs

*Tracked in [Kanban Board](../todo/)*

## Diagrams

### Activity Diagram (Dashboard & Analytics Flow)

```mermaid
flowchart LR
    A[User UI] -->|Opens Dashboard| B[Fetch Wallets & Recent Transactions]
    A -->|Taps wallet chip in BalanceHeader| C[Toggle selectedWalletId Filter]
    A -->|Opens Analytics| D[Select Month/Year via MonthNavigator]
    B --> E[useWalletStore & useTransactionStore]
    C --> E
    D --> F[useCategoryStore.setSelectedDate]
    E --> G[Render BalanceHeader & 5 Recent Transactions]
    F --> H[Query Expense Totals per Category]
    H --> I[Render TrendChart, PieChart & Expense CategoryCards]
```

### Sequence Diagram (Analytics Month Filtering)

```mermaid
sequenceDiagram
    participant UI as Analytics Screen
    participant Store as useCategoryStore
    participant Service as category.service.ts
    participant DB as SQLite

    UI->>UI: Pick Month/Year in MonthNavigator (e.g. July 2026)
    UI->>Store: setSelectedDate(month, year)
    Store->>Store: Compute startDate & endDate for month
    Store->>Service: getCategories(startDate, endDate)
    Service->>DB: SELECT categories LEFT JOIN transactions (type = category.type, transaction_date BETWEEN startDate AND endDate); Analytics then keeps expense categories only
    DB-->>Service: Raw aggregated rows (SUM amount, COUNT id)
    Service-->>Store: Return mapped Categories[] with totalAmount
    Store->>Store: Update local state
    Store-->>UI: Render PieChart & CategoryCards
```
