import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import { getAnalytics } from './analytics.server';
import { listBudgetsProgress } from './budgets-read.server';
import { listCategories } from './categories-read.server';
import { getOverview } from './overview.server';
import { listTransactions } from './transactions-read.server';

// Hand-computed seed expectations (computed by hand below, never by
// calling the code under test). Calendar facts for 2026, verified
// against Intl in the weekday test: Feb 1 = Sunday, Feb 2 = Monday,
// Feb 8 = Sunday, Feb 9 = Monday, Mar 1 = Sunday, Mar 9 = Monday,
// Mar 10 = Tuesday, Mar 15 = Sunday. Asia/Jakarta is UTC+7 with no
// DST, so Jakarta midnight = 17:00Z the previous day.
//
// User A's February transactions and their Jakarta weekdays:
// - boundary 2026-01-31T17:30Z = Feb 1 00:30 Jakarta (Sunday), but
//   Jan 31 in UTC. Expense food 10000.
// - weekly food 2026-02-03T10:00Z, Tuesday, expense food 30000.
// - bank lunch 2026-02-04T05:00Z, Wednesday, expense food 2000 (bank).
// - salary 2026-02-05T04:00Z, income salary 2100000.
// - transfer 2026-02-06T04:00Z, transfer 40000 main -> bank.
// - tie pair 2026-02-08T03:00Z, Sunday: transport expense 5000 and
//   uncategorized expense 7000 at the same instant (ids tie-b/tie-a).
// - bonus 2026-02-09T09:00Z, Monday, income salary 1000.
// - top-up 2026-02-09T10:00Z, Monday, expense food 20000.
// January: salary income 2000000 (Jan 10), food expense 50000 (Jan 12).
//
// Overview at 2026-02-15T12:00Z:
// - Jakarta Feb: income 2100000+1000 = 2101000;
//   expense 10000+30000+20000+2000+5000+7000 = 74000; net 2027000.
//   Jakarta Jan: income 2000000; expense 50000; net 1950000.
// - UTC Feb: expense 74000-10000 = 64000 (boundary falls in Jan);
//   UTC Jan expense 50000+10000 = 60000.
//
// Weekday expense totals, Jakarta Feb, Mon..Sun:
// Mon 20000 (top-up; bonus is income), Tue 30000, Wed 2000, Thu 0,
// Fri 0 (transfer excluded), Sat 0, Sun 5000+7000+10000 = 22000.
//
// Category breakdown, Jakarta Feb, expense categories only:
// Food 10000+30000+20000+2000 = 62000; Transport 5000.
// The uncategorized 7000 is excluded (mobile donut parity; see the
// analytics service) while still counting in cashflow/weekday above.
//
// Budgets (stored windows, all in March so they never disturb the
// February dataset; nowISO 2026-03-15T12:00Z):
// - daily 10000, window Mar 10 Jakarta: in-window expenses
//   2026-03-09T17:30Z (Mar 10 00:30 Jakarta) 4000 +
//   2026-03-10T16:30Z (Mar 10 23:30 Jakarta) 1000 = spent 5000 (50%,
//   under). The Mar 9 23:30 Jakarta (3000) and Mar 11 00:30 Jakarta
//   (9999) amounts, a 100000 income and a 100000 transfer in-window
//   are all excluded.
// - weekly 10000, window Mon Mar 9 - Sun Mar 15 Jakarta: in-window
//   3000 + 4000 = 7000 spent, exactly 70% -> under (the mobile meter
//   colors segments 1-7 primary; warning segments only appear above
//   70%).
// - monthly 10000, March window: 6000 + 4000 = 10000 spent, exactly
//   100% -> near, not over (over = spent > amount).
// - near 10000, March window: spent 8000 (80%) -> near.
// - over 10000, March window: spent 15000 (150% uncapped) -> over.

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;
const userA = `read-test-a-${userSuffix}`;
const userB = `read-test-b-${userSuffix}`;

const jakarta = 'Asia/Jakarta';
const atFeb = '2026-02-15T12:00:00.000Z';
const atMar = '2026-03-15T12:00:00.000Z';

// Shared client ids under both users: composite (userId, id) keys must
// keep every read inside the caller's namespace, names included.
const walletMain = `wallet-shared-${userSuffix}`;
const walletBank = `wallet-bank-${userSuffix}`;
const catFood = `cat-food-${userSuffix}`;
const catSalary = `cat-salary-${userSuffix}`;
const catTransport = `cat-transport-${userSuffix}`;
const catDaily = `bcat-daily-${userSuffix}`;
const catWeekly = `bcat-weekly-${userSuffix}`;
const catMonthly = `bcat-monthly-${userSuffix}`;
const catNear = `bcat-near-${userSuffix}`;
const catOver = `bcat-over-${userSuffix}`;

const budgetDaily = `budget-daily-${userSuffix}`;
const budgetWeekly = `budget-weekly-${userSuffix}`;
const budgetMonthly = `budget-monthly-${userSuffix}`;
const budgetNear = `budget-near-${userSuffix}`;
const budgetOver = `budget-over-${userSuffix}`;
const budgetB = `budget-b-${userSuffix}`;

const txBoundary = `tx-boundary-${userSuffix}`;
const txJanSalary = `tx-jan-salary-${userSuffix}`;
const txJanFood = `tx-jan-food-${userSuffix}`;
const txFebSalary = `tx-feb-salary-${userSuffix}`;
const txBonus = `tx-bonus-${userSuffix}`;
const txWeeklyFood = `tx-weekly-food-${userSuffix}`;
const txTopup = `tx-topup-${userSuffix}`;
const txBankLunch = `tx-bank-lunch-${userSuffix}`;
const txTieA = `tx-tie-a-${userSuffix}`;
const txTieB = `tx-tie-b-${userSuffix}`;
const txTransfer = `tx-transfer-${userSuffix}`;
const txDailyTransfer = `tx-d-transfer-${userSuffix}`;

describe.skipIf(!testDatabaseUrl)('dashboard read services (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });

    await db.insert(schema.authUser).values([
      { id: userA, name: 'Read Test A', email: `${userA}@example.invalid` },
      { id: userB, name: 'Read Test B', email: `${userB}@example.invalid` }
    ]);

    await db.insert(schema.wallets).values([
      {
        id: walletMain,
        userId: userA,
        name: 'A Main',
        type: 'cash',
        icon: 'cash-outline',
        balance: 800000,
        initialBalance: 800000,
        createdAt: new Date('2026-01-01T00:00:00.000Z')
      },
      {
        id: walletBank,
        userId: userA,
        name: 'A Bank',
        type: 'bank',
        icon: 'card-outline',
        balance: 350000,
        initialBalance: 350000,
        createdAt: new Date('2026-01-02T00:00:00.000Z')
      },
      {
        id: walletMain,
        userId: userB,
        name: 'B Main',
        type: 'cash',
        icon: 'cash-outline',
        balance: 999999,
        initialBalance: 999999,
        createdAt: new Date('2026-01-01T00:00:00.000Z')
      }
    ]);

    await db.insert(schema.categories).values([
      {
        id: catFood,
        userId: userA,
        name: 'Food',
        type: 'expense',
        icon: 'fast-food',
        color: '#f43f5e'
      },
      {
        id: catSalary,
        userId: userA,
        name: 'Salary',
        type: 'income',
        icon: 'briefcase',
        color: '#10b981'
      },
      {
        id: catTransport,
        userId: userA,
        name: 'Transport',
        type: 'expense',
        icon: 'bus',
        color: '#f59e0b'
      },
      {
        id: catDaily,
        userId: userA,
        name: 'Daily Cat',
        type: 'expense',
        icon: 'calendar',
        color: '#111111'
      },
      {
        id: catWeekly,
        userId: userA,
        name: 'Week Cat',
        type: 'expense',
        icon: 'calendar',
        color: '#222222'
      },
      {
        id: catMonthly,
        userId: userA,
        name: 'Month Cat',
        type: 'expense',
        icon: 'calendar',
        color: '#333333'
      },
      {
        id: catNear,
        userId: userA,
        name: 'Near Cat',
        type: 'expense',
        icon: 'calendar',
        color: '#444444'
      },
      {
        id: catOver,
        userId: userA,
        name: 'Over Cat',
        type: 'expense',
        icon: 'calendar',
        color: '#555555'
      },
      {
        id: catFood,
        userId: userB,
        name: 'B Food',
        type: 'expense',
        icon: 'fast-food',
        color: '#0000ff'
      }
    ]);

    type TxSeed = {
      walletId?: string;
      categoryId?: string | null;
      amount: number;
      type: 'income' | 'expense' | 'transfer';
      targetWalletId?: string | null;
      notes?: string | null;
      transactionDate: Date;
      userId?: string;
    };
    const tx = (id: string, seed: TxSeed): typeof schema.transactions.$inferInsert => ({
      id,
      userId: seed.userId ?? userA,
      walletId: seed.walletId ?? walletMain,
      categoryId: seed.categoryId ?? null,
      amount: seed.amount,
      type: seed.type,
      targetWalletId: seed.targetWalletId ?? null,
      notes: seed.notes ?? null,
      transactionDate: seed.transactionDate
    });

    await db.insert(schema.transactions).values([
      tx(txJanSalary, {
        categoryId: catSalary,
        amount: 2000000,
        type: 'income',
        notes: 'January salary',
        transactionDate: new Date('2026-01-10T04:00:00.000Z')
      }),
      tx(txJanFood, {
        categoryId: catFood,
        amount: 50000,
        type: 'expense',
        notes: 'January groceries',
        transactionDate: new Date('2026-01-12T04:00:00.000Z')
      }),
      tx(txBoundary, {
        categoryId: catFood,
        amount: 10000,
        type: 'expense',
        notes: 'Month boundary dinner',
        transactionDate: new Date('2026-01-31T17:30:00.000Z')
      }),
      tx(txWeeklyFood, {
        categoryId: catFood,
        amount: 30000,
        type: 'expense',
        notes: 'Weekly Groceries run',
        transactionDate: new Date('2026-02-03T10:00:00.000Z')
      }),
      tx(txBankLunch, {
        walletId: walletBank,
        categoryId: catFood,
        amount: 2000,
        type: 'expense',
        notes: 'Card lunch weekly_report',
        transactionDate: new Date('2026-02-04T05:00:00.000Z')
      }),
      tx(txFebSalary, {
        categoryId: catSalary,
        amount: 2100000,
        type: 'income',
        notes: 'February salary',
        transactionDate: new Date('2026-02-05T04:00:00.000Z')
      }),
      tx(txTransfer, {
        amount: 40000,
        type: 'transfer',
        targetWalletId: walletBank,
        notes: 'Move to bank',
        transactionDate: new Date('2026-02-06T04:00:00.000Z')
      }),
      tx(txTieB, {
        categoryId: catTransport,
        amount: 5000,
        type: 'expense',
        notes: 'Bus fare',
        transactionDate: new Date('2026-02-08T03:00:00.000Z')
      }),
      tx(txTieA, {
        amount: 7000,
        type: 'expense',
        notes: 'Uncategorized snack',
        transactionDate: new Date('2026-02-08T03:00:00.000Z')
      }),
      tx(txBonus, {
        categoryId: catSalary,
        amount: 1000,
        type: 'income',
        notes: 'Monday bonus',
        transactionDate: new Date('2026-02-09T09:00:00.000Z')
      }),
      tx(txTopup, {
        categoryId: catFood,
        amount: 20000,
        type: 'expense',
        notes: 'groceries top-up_50%_off',
        transactionDate: new Date('2026-02-09T10:00:00.000Z')
      }),
      // March budget-window transactions (notes deliberately avoid the
      // search probes below: no "groceries", "weekly", "%" or "_").
      tx(`tx-d-before-${userSuffix}`, {
        categoryId: catDaily,
        amount: 3000,
        type: 'expense',
        notes: 'daily before window',
        transactionDate: new Date('2026-03-09T16:30:00.000Z')
      }),
      tx(`tx-d-in-early-${userSuffix}`, {
        categoryId: catDaily,
        amount: 4000,
        type: 'expense',
        notes: 'daily window entry',
        transactionDate: new Date('2026-03-09T17:30:00.000Z')
      }),
      tx(`tx-d-in-late-${userSuffix}`, {
        categoryId: catDaily,
        amount: 1000,
        type: 'expense',
        notes: 'daily window late',
        transactionDate: new Date('2026-03-10T16:30:00.000Z')
      }),
      tx(`tx-d-after-${userSuffix}`, {
        categoryId: catDaily,
        amount: 9999,
        type: 'expense',
        notes: 'daily after window',
        transactionDate: new Date('2026-03-10T17:30:00.000Z')
      }),
      tx(`tx-d-income-${userSuffix}`, {
        categoryId: catDaily,
        amount: 100000,
        type: 'income',
        notes: 'daily income excluded',
        transactionDate: new Date('2026-03-10T05:00:00.000Z')
      }),
      tx(txDailyTransfer, {
        categoryId: catDaily,
        amount: 100000,
        type: 'transfer',
        targetWalletId: walletBank,
        notes: 'daily transfer excluded',
        transactionDate: new Date('2026-03-10T06:00:00.000Z')
      }),
      tx(`tx-w-before-${userSuffix}`, {
        categoryId: catWeekly,
        amount: 2000,
        type: 'expense',
        notes: 'week before window',
        transactionDate: new Date('2026-03-08T16:30:00.000Z')
      }),
      tx(`tx-w-start-${userSuffix}`, {
        categoryId: catWeekly,
        amount: 3000,
        type: 'expense',
        notes: 'week window start',
        transactionDate: new Date('2026-03-08T17:30:00.000Z')
      }),
      tx(`tx-w-end-${userSuffix}`, {
        categoryId: catWeekly,
        amount: 4000,
        type: 'expense',
        notes: 'week window end',
        transactionDate: new Date('2026-03-15T16:30:00.000Z')
      }),
      tx(`tx-w-after-${userSuffix}`, {
        categoryId: catWeekly,
        amount: 5000,
        type: 'expense',
        notes: 'week after window',
        transactionDate: new Date('2026-03-15T17:30:00.000Z')
      }),
      tx(`tx-m-1-${userSuffix}`, {
        categoryId: catMonthly,
        amount: 6000,
        type: 'expense',
        notes: 'month window entry',
        transactionDate: new Date('2026-03-02T03:00:00.000Z')
      }),
      tx(`tx-m-2-${userSuffix}`, {
        categoryId: catMonthly,
        amount: 4000,
        type: 'expense',
        notes: 'month window mid',
        transactionDate: new Date('2026-03-14T03:00:00.000Z')
      }),
      tx(`tx-m-after-${userSuffix}`, {
        categoryId: catMonthly,
        amount: 9000,
        type: 'expense',
        notes: 'month after window',
        transactionDate: new Date('2026-03-31T17:30:00.000Z')
      }),
      tx(`tx-over-${userSuffix}`, {
        categoryId: catOver,
        amount: 15000,
        type: 'expense',
        notes: 'over window entry',
        transactionDate: new Date('2026-03-05T03:00:00.000Z')
      }),
      tx(`tx-near-${userSuffix}`, {
        categoryId: catNear,
        amount: 8000,
        type: 'expense',
        notes: 'near window entry',
        transactionDate: new Date('2026-03-05T04:00:00.000Z')
      }),
      // User B shares the wallet/category/transaction ids above; its
      // boundary-lookalike row must never leak into A's reads.
      tx(txBoundary, {
        userId: userB,
        categoryId: catFood,
        amount: 555000,
        type: 'expense',
        notes: 'B boundary lookalike',
        transactionDate: new Date('2026-01-31T17:30:00.000Z')
      })
    ]);

    const marchStart = new Date('2026-02-28T17:00:00.000Z');
    const marchEnd = new Date('2026-03-31T16:59:59.999Z');
    await db.insert(schema.budgets).values([
      {
        id: budgetDaily,
        userId: userA,
        categoryId: catDaily,
        amount: 10000,
        period: 'daily',
        startDate: new Date('2026-03-09T17:00:00.000Z'),
        endDate: new Date('2026-03-10T16:59:59.999Z')
      },
      {
        id: budgetWeekly,
        userId: userA,
        categoryId: catWeekly,
        amount: 10000,
        period: 'weekly',
        startDate: new Date('2026-03-08T17:00:00.000Z'),
        endDate: new Date('2026-03-15T16:59:59.999Z')
      },
      {
        id: budgetMonthly,
        userId: userA,
        categoryId: catMonthly,
        amount: 10000,
        period: 'monthly',
        startDate: marchStart,
        endDate: marchEnd
      },
      {
        id: budgetNear,
        userId: userA,
        categoryId: catNear,
        amount: 10000,
        period: 'monthly',
        startDate: marchStart,
        endDate: marchEnd
      },
      {
        id: budgetOver,
        userId: userA,
        categoryId: catOver,
        amount: 10000,
        period: 'monthly',
        startDate: marchStart,
        endDate: marchEnd
      },
      {
        id: budgetB,
        userId: userB,
        categoryId: catFood,
        amount: 100000,
        period: 'monthly',
        startDate: new Date('2026-01-31T17:00:00.000Z'),
        endDate: new Date('2026-02-28T16:59:59.999Z')
      }
    ]);
  });

  afterAll(async () => {
    await pool.query('delete from "user" where id in ($1, $2)', [userA, userB]);
    await pool.end();
  });

  it('overview: February boundary follows timeZone (Jakarta Feb vs UTC Jan)', async () => {
    const jakartaView = await getOverview(db, { userId: userA, timeZone: jakarta, at: atFeb });
    expect(jakartaView.totalBalanceIdr).toBe(1150000);
    expect(jakartaView.wallets).toEqual([
      { id: walletMain, name: 'A Main', type: 'cash', icon: 'cash-outline', balanceIdr: 800000 },
      { id: walletBank, name: 'A Bank', type: 'bank', icon: 'card-outline', balanceIdr: 350000 }
    ]);
    expect(jakartaView.currentPeriod).toEqual({
      incomeIdr: 2101000,
      expenseIdr: 74000,
      netIdr: 2027000
    });
    expect(jakartaView.previousPeriod).toEqual({
      incomeIdr: 2000000,
      expenseIdr: 50000,
      netIdr: 1950000
    });

    const utcView = await getOverview(db, { userId: userA, timeZone: 'UTC', at: atFeb });
    expect(utcView.currentPeriod).toEqual({
      incomeIdr: 2101000,
      expenseIdr: 64000,
      netIdr: 2037000
    });
    expect(utcView.previousPeriod).toEqual({
      incomeIdr: 2000000,
      expenseIdr: 60000,
      netIdr: 1940000
    });
  });

  it('overview: omitted at defaults to now for wallets; invalid inputs throw', async () => {
    const view = await getOverview(db, { userId: userA, timeZone: jakarta });
    expect(view.totalBalanceIdr).toBe(1150000);
    expect(view.wallets).toHaveLength(2);

    await expect(
      getOverview(db, { userId: userA, timeZone: 'Invalid/Zone', at: atFeb })
    ).rejects.toThrow(/Invalid timeZone.*Invalid\/Zone/);
    await expect(
      getOverview(db, { userId: userA, timeZone: jakarta, at: 'not-a-date' })
    ).rejects.toThrow(/Invalid at/);
  });

  it('analytics: Mon-first weekday totals are expense-only and tz-scoped to the month', async () => {
    const weekdayOf = (iso: string) =>
      new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(iso));
    expect(weekdayOf('2026-02-09T12:00:00Z')).toBe('Mon');
    expect(weekdayOf('2026-02-08T12:00:00Z')).toBe('Sun');
    expect(weekdayOf('2026-02-01T12:00:00Z')).toBe('Sun');

    const jakartaView = await getAnalytics(db, { userId: userA, timeZone: jakarta, at: atFeb });
    expect(jakartaView.weekdayExpenseTotalsIdr).toEqual([20000, 30000, 2000, 0, 0, 0, 22000]);
    expect(jakartaView.cashflow.current).toEqual({
      incomeIdr: 2101000,
      expenseIdr: 74000,
      netIdr: 2027000
    });
    expect(jakartaView.cashflow.previous).toEqual({
      incomeIdr: 2000000,
      expenseIdr: 50000,
      netIdr: 1950000
    });

    const utcView = await getAnalytics(db, { userId: userA, timeZone: 'UTC', at: atFeb });
    expect(utcView.weekdayExpenseTotalsIdr).toEqual([20000, 30000, 2000, 0, 0, 0, 12000]);
  });

  it('analytics: 8 Monday-started weeks ending with the current week in tz', async () => {
    const view = await getAnalytics(db, { userId: userA, timeZone: jakarta, at: atFeb });
    // Mondays in Jakarta; weekStartISO is the Monday midnight instant.
    // Hand-computed buckets (Jakarta weeks):
    // Dec22: -, Dec29: -, Jan5: income Jan10 salary 2000000,
    // Jan12: expense Jan12 food 50000, Jan19: -, Jan26: expense
    // boundary (Feb1 00:30 Jakarta) 10000, Feb2: income 2100000 +
    // expense 30000+2000+5000+7000 = 44000 (transfer excluded),
    // Feb9 (current): income bonus 1000 + expense top-up 20000.
    expect(view.weeklyTrend).toEqual([
      { weekStartISO: '2025-12-21T17:00:00.000Z', incomeIdr: 0, expenseIdr: 0 },
      { weekStartISO: '2025-12-28T17:00:00.000Z', incomeIdr: 0, expenseIdr: 0 },
      { weekStartISO: '2026-01-04T17:00:00.000Z', incomeIdr: 2000000, expenseIdr: 0 },
      { weekStartISO: '2026-01-11T17:00:00.000Z', incomeIdr: 0, expenseIdr: 50000 },
      { weekStartISO: '2026-01-18T17:00:00.000Z', incomeIdr: 0, expenseIdr: 0 },
      { weekStartISO: '2026-01-25T17:00:00.000Z', incomeIdr: 0, expenseIdr: 10000 },
      { weekStartISO: '2026-02-01T17:00:00.000Z', incomeIdr: 2100000, expenseIdr: 44000 },
      { weekStartISO: '2026-02-08T17:00:00.000Z', incomeIdr: 1000, expenseIdr: 20000 }
    ]);
  });

  it('analytics: category breakdown is expense-only, current month, uncategorized excluded', async () => {
    const view = await getAnalytics(db, { userId: userA, timeZone: jakarta, at: atFeb });
    expect(view.categoryBreakdown).toEqual([
      { categoryId: catFood, name: 'Food', icon: 'fast-food', color: '#f43f5e', totalIdr: 62000 },
      { categoryId: catTransport, name: 'Transport', icon: 'bus', color: '#f59e0b', totalIdr: 5000 }
    ]);

    const utcView = await getAnalytics(db, { userId: userA, timeZone: 'UTC', at: atFeb });
    expect(utcView.categoryBreakdown).toEqual([
      { categoryId: catFood, name: 'Food', icon: 'fast-food', color: '#f43f5e', totalIdr: 52000 },
      { categoryId: catTransport, name: 'Transport', icon: 'bus', color: '#f59e0b', totalIdr: 5000 }
    ]);
  });

  it('transactions: month filter respects tz; order is date DESC, id DESC', async () => {
    const febJakarta = await listTransactions(db, {
      userId: userA,
      timeZone: jakarta,
      month: '2026-02',
      page: 1,
      pageSize: 50
    });
    expect(febJakarta.total).toBe(9);
    expect(febJakarta.rows.map((row) => row.id)).toEqual([
      txTopup,
      txBonus,
      txTieB,
      txTieA,
      txTransfer,
      txFebSalary,
      txBankLunch,
      txWeeklyFood,
      txBoundary
    ]);

    const febUtc = await listTransactions(db, {
      userId: userA,
      timeZone: 'UTC',
      month: '2026-02',
      page: 1,
      pageSize: 50
    });
    expect(febUtc.total).toBe(8);
    expect(febUtc.rows.map((row) => row.id)).not.toContain(txBoundary);

    const janJakarta = await listTransactions(db, {
      userId: userA,
      timeZone: jakarta,
      month: '2026-01',
      page: 1,
      pageSize: 50
    });
    expect(janJakarta.rows.map((row) => row.id)).toEqual([txJanFood, txJanSalary]);

    const janUtc = await listTransactions(db, {
      userId: userA,
      timeZone: 'UTC',
      month: '2026-01',
      page: 1,
      pageSize: 50
    });
    expect(janUtc.rows.map((row) => row.id)).toEqual([txBoundary, txJanFood, txJanSalary]);
  });

  it('transactions: pagination slices with stable total; page/pageSize clamp', async () => {
    const base = { userId: userA, timeZone: jakarta, month: '2026-02', pageSize: 4 };
    const page1 = await listTransactions(db, { ...base, page: 1 });
    const page2 = await listTransactions(db, { ...base, page: 2 });
    const page3 = await listTransactions(db, { ...base, page: 3 });
    expect(page1.total).toBe(9);
    expect(page1.rows.map((row) => row.id)).toEqual([txTopup, txBonus, txTieB, txTieA]);
    expect(page2.rows.map((row) => row.id)).toEqual([
      txTransfer,
      txFebSalary,
      txBankLunch,
      txWeeklyFood
    ]);
    expect(page3.rows.map((row) => row.id)).toEqual([txBoundary]);

    const clamped = await listTransactions(db, {
      userId: userA,
      timeZone: jakarta,
      month: '2026-02',
      page: 0,
      pageSize: 9999
    });
    expect(clamped.total).toBe(9);
    expect(clamped.rows).toHaveLength(9);

    const beyond = await listTransactions(db, {
      userId: userA,
      timeZone: jakarta,
      month: '2026-02',
      page: 999,
      pageSize: 4
    });
    expect(beyond.rows).toEqual([]);
    expect(beyond.total).toBe(9);
  });

  it('transactions: rows carry joined names (composited) and exact-instant range filters', async () => {
    const feb = await listTransactions(db, {
      userId: userA,
      timeZone: jakarta,
      month: '2026-02',
      page: 1,
      pageSize: 50
    });
    const byId = new Map(feb.rows.map((row) => [row.id, row]));
    expect(byId.get(txBoundary)).toEqual({
      id: txBoundary,
      walletName: 'A Main',
      categoryId: catFood,
      categoryName: 'Food',
      categoryIcon: 'fast-food',
      categoryColor: '#f43f5e',
      type: 'expense',
      targetWalletName: null,
      amountIdr: 10000,
      notes: 'Month boundary dinner',
      transactionDateISO: '2026-01-31T17:30:00.000Z'
    });
    expect(byId.get(txTransfer)).toMatchObject({
      walletName: 'A Main',
      categoryId: null,
      categoryName: null,
      categoryIcon: null,
      categoryColor: null,
      targetWalletName: 'A Bank',
      amountIdr: 40000
    });
    expect(byId.get(txTieA)?.categoryName).toBeNull();

    // dateFromISO/dateToISO are exact instants with gte/lte semantics:
    // the tie pair shares one instant and both bounds equal it.
    const tie = await listTransactions(db, {
      userId: userA,
      timeZone: jakarta,
      dateFromISO: '2026-02-08T03:00:00.000Z',
      dateToISO: '2026-02-08T03:00:00.000Z',
      page: 1,
      pageSize: 50
    });
    expect(tie.total).toBe(2);
    expect(tie.rows.map((row) => row.id)).toEqual([txTieB, txTieA]);
  });

  it('transactions: wallet filter matches source OR target (mobile semantics); category/type filters', async () => {
    const bank = await listTransactions(db, {
      userId: userA,
      timeZone: jakarta,
      walletId: walletBank,
      page: 1,
      pageSize: 50
    });
    // March's daily-budget transfer also targets the bank wallet.
    expect(bank.rows.map((row) => row.id)).toEqual([txDailyTransfer, txTransfer, txBankLunch]);

    const food = await listTransactions(db, {
      userId: userA,
      timeZone: jakarta,
      categoryId: catFood,
      page: 1,
      pageSize: 50
    });
    expect(food.total).toBe(5);

    const febIncome = await listTransactions(db, {
      userId: userA,
      timeZone: jakarta,
      month: '2026-02',
      type: 'income',
      page: 1,
      pageSize: 50
    });
    expect(febIncome.rows.map((row) => row.id)).toEqual([txBonus, txFebSalary]);
  });

  it('transactions: search is case-insensitive substring with literal % and _ (no wildcards, no injection)', async () => {
    const search = (value: string) =>
      listTransactions(db, {
        userId: userA,
        timeZone: jakarta,
        search: value,
        page: 1,
        pageSize: 50
      });

    expect((await search('GROCERIES')).rows.map((row) => row.id).sort()).toEqual(
      [txJanFood, txWeeklyFood, txTopup].sort()
    );
    expect((await search('weekly')).total).toBe(2);
    expect((await search('%')).rows.map((row) => row.id)).toEqual([txTopup]);
    expect((await search('50%_')).rows.map((row) => row.id)).toEqual([txTopup]);
    expect((await search('_')).total).toBe(2);
    expect((await search("' OR '1'='1")).total).toBe(0);
    expect((await search('')).total).toBeGreaterThan(0);
  });

  it('transactions: invalid month, type, dates and timezone are rejected', async () => {
    const base = { userId: userA, timeZone: jakarta, page: 1, pageSize: 10 };
    await expect(listTransactions(db, { ...base, month: '2026-13' })).rejects.toThrow(
      /Invalid month/
    );
    await expect(listTransactions(db, { ...base, month: '2026-2' })).rejects.toThrow(
      /Invalid month/
    );
    await expect(listTransactions(db, { ...base, month: '2026-02-01' })).rejects.toThrow(
      /Invalid month/
    );
    await expect(listTransactions(db, { ...base, type: 'bogus' })).rejects.toThrow(/Invalid type/);
    await expect(listTransactions(db, { ...base, dateFromISO: 'nope' })).rejects.toThrow(
      /Invalid dateFromISO/
    );
    await expect(listTransactions(db, { ...base, timeZone: 'Mars/Olympus' })).rejects.toThrow(
      /Invalid timeZone.*Mars\/Olympus/
    );
  });

  it('categories: full user list ordered type-then-name, isolated per user', async () => {
    const rowsA = await listCategories(db, { userId: userA });
    // type ASC groups expense before income; name ASC within type.
    expect(rowsA.map((row) => row.id)).toEqual([
      catDaily,
      catFood,
      catMonthly,
      catNear,
      catOver,
      catTransport,
      catWeekly,
      catSalary
    ]);
    expect(rowsA[1]).toEqual({
      id: catFood,
      name: 'Food',
      type: 'expense',
      icon: 'fast-food',
      color: '#f43f5e'
    });
    // Income-only and zero-spend categories are present (filter completeness).
    expect(rowsA.find((row) => row.id === catSalary)?.type).toBe('income');
    expect(rowsA.find((row) => row.id === catOver)?.name).toBe('Over Cat');

    const rowsB = await listCategories(db, { userId: userB });
    expect(rowsB).toEqual([
      { id: catFood, name: 'B Food', type: 'expense', icon: 'fast-food', color: '#0000ff' }
    ]);
  });

  it('budgets: stored daily/weekly/monthly windows in tz; percent uncapped; meter thresholds', async () => {
    const result = await listBudgetsProgress(db, {
      userId: userA,
      timeZone: jakarta,
      nowISO: atMar
    });
    expect(result).toHaveLength(5);
    const byId = new Map(result.map((row) => [row.id, row]));

    expect(byId.get(budgetDaily)).toEqual({
      id: budgetDaily,
      categoryId: catDaily,
      categoryName: 'Daily Cat',
      period: 'daily',
      amountIdr: 10000,
      spentIdr: 5000,
      percent: 50,
      status: 'under'
    });
    // Exactly 70%: 7 filled segments, all primary (index < 7), so the
    // mobile meter is still 'under'; warning segments need > 70%.
    expect(byId.get(budgetWeekly)).toMatchObject({ spentIdr: 7000, percent: 70, status: 'under' });
    // Exactly 100%: near-limit (all warning segments), not over.
    expect(byId.get(budgetMonthly)).toMatchObject({
      spentIdr: 10000,
      percent: 100,
      status: 'near'
    });
    expect(byId.get(budgetNear)).toMatchObject({ spentIdr: 8000, percent: 80, status: 'near' });
    expect(byId.get(budgetOver)).toMatchObject({ spentIdr: 15000, percent: 150, status: 'over' });

    // Listing follows the mobile budgets view: only budgets whose
    // stored window overlaps the tz month containing nowISO appear.
    const febView = await listBudgetsProgress(db, {
      userId: userA,
      timeZone: jakarta,
      nowISO: atFeb
    });
    expect(febView).toEqual([]);

    await expect(
      listBudgetsProgress(db, { userId: userA, timeZone: 'Invalid/Zone', nowISO: atMar })
    ).rejects.toThrow(/Invalid timeZone/);
    await expect(
      listBudgetsProgress(db, { userId: userA, timeZone: jakarta, nowISO: 'nope' })
    ).rejects.toThrow(/Invalid nowISO/);
  });

  it('isolation: user B rows (same ids) are invisible to user A in every service, names included', async () => {
    const overviewB = await getOverview(db, { userId: userB, timeZone: jakarta, at: atFeb });
    expect(overviewB.totalBalanceIdr).toBe(999999);
    expect(overviewB.wallets).toEqual([
      { id: walletMain, name: 'B Main', type: 'cash', icon: 'cash-outline', balanceIdr: 999999 }
    ]);
    // B's only February (Jakarta) transaction is its 555000 boundary
    // lookalike; A's boundary row stays 10000 in A's reads above.
    expect(overviewB.currentPeriod).toEqual({ incomeIdr: 0, expenseIdr: 555000, netIdr: -555000 });

    const febA = await listTransactions(db, {
      userId: userA,
      timeZone: jakarta,
      month: '2026-02',
      page: 1,
      pageSize: 50
    });
    expect(
      febA.rows.every((row) => row.walletName === 'A Main' || row.walletName === 'A Bank')
    ).toBe(true);
    expect(febA.rows.map((row) => row.notes)).not.toContain('B boundary lookalike');

    const analyticsB = await getAnalytics(db, { userId: userB, timeZone: jakarta, at: atFeb });
    expect(analyticsB.categoryBreakdown).toEqual([
      { categoryId: catFood, name: 'B Food', icon: 'fast-food', color: '#0000ff', totalIdr: 555000 }
    ]);
    expect(analyticsB.weekdayExpenseTotalsIdr).toEqual([0, 0, 0, 0, 0, 0, 555000]);

    const budgetsB = await listBudgetsProgress(db, {
      userId: userB,
      timeZone: jakarta,
      nowISO: atFeb
    });
    expect(budgetsB).toEqual([
      {
        id: budgetB,
        categoryId: catFood,
        categoryName: 'B Food',
        period: 'monthly',
        amountIdr: 100000,
        spentIdr: 555000,
        percent: 555,
        status: 'over'
      }
    ]);

    const budgetsAInBMonth = await listBudgetsProgress(db, {
      userId: userA,
      timeZone: jakarta,
      nowISO: atFeb
    });
    expect(budgetsAInBMonth.map((row) => row.id)).not.toContain(budgetB);
  });
});
