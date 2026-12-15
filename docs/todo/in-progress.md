# In Progress

## Agreed implementation targets (grilling decisions, 2026-12-16)

Decisions below are locked in docs, but their **code has not landed yet**. Do not mark them complete until implemented and verified; do not commit docs claiming the behavior exists until then.

- [ ] **[Transactions]** Search completeness within the active period: when a search query is active on the Transactions tab, loading auto-completes the active month/date-range (instead of filtering only the already-loaded first batch), and the result/empty scope label is dynamic — month name in month mode, actual date-range text in range mode.
- [ ] **[Wallets/Settings]** Persist the balance-hiding preference (`isBalanceHidden`) across launches instead of resetting to hidden on every launch (initial default remains hidden).
- [ ] **[Security]** Settings PIN sheets follow the hybrid pattern: dot indicator per field, explicit Save/Change submit retained (no auto-submit in Settings), and auto-advance focus to the next field when a field reaches 4 digits. Lock-screen behavior (`PinDotsInput` + auto-submit) is already shipped and unchanged.
- [ ] **[App]** Startup polish (user-visible): loading surface consistent with splash, plain-language migration-error state with retry and app version, and no raw `error.message` shown to users.

## Docs Win fixes (code pending)

Product-documented behavior the app does not yet match. These are the remaining “docs win” items from the 2026-12-16 cross-check; the PIN Settings and startup items above are the same work as Docs Win items 6–7, so they are tracked once in the grilling section rather than duplicated here.

- [ ] **[Dashboard]** Recent-transactions scope: fetch up to 5 most recent transactions respecting the selected wallet filter server-side (`store/useTransactionStore.ts` `fetchDashboardTransactions` + `app/(tabs)/dashboard.tsx`), instead of taking 10 current-month transactions, slicing 5, and filtering client-side — wallet filtering and new-month recency must not depend on that batch.
- [ ] **[Analytics/Budgets]** BudgetsView month semantics: the “Budgets for {month}” heading follows the selected month, but `fetchBudgets()` returns all budgets and each total is computed over the budget's own period. Make the list match the month (budgets overlapping the selected month, with period/range shown on the card) so the heading does not misdescribe the data.
- [ ] **[Budgets]** Refresh budgets after transaction create/update/delete (currently only `sync:completed` refreshes `useBudgetStore`), so budget progress never shows stale spent totals after a transaction mutation.
- [ ] **[Transactions]** Add Transaction category visibility (report E1): verify on a small device and fix the layout so the first category row and its full label are visible without scrolling above the numpad (currently wallet block precedes the category selector and scroll bottom padding is minimal).
- [ ] **[DB]** Wallet FK integrity: change `transactions.wallet_id` / `target_wallet_id` references to `ON DELETE RESTRICT` (currently cascade in `db/schema.ts`) and generate the migration in the same commit, so the database enforces the documented deletion-block policy even outside `wallet.service.ts` guards; delete errors must stay user-friendly.
