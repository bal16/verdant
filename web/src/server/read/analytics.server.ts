import { and, eq, gte, inArray, lt, sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { categories, transactions } from '../db/schema';
import { getPeriodCashflow, type OverviewPeriod } from './overview.server';
import {
  addCalendarDays,
  assertValidTimeZone,
  getZonedCalendarDate,
  mondayIndexOfCalendarDate,
  monthRangeContaining,
  previousMonthRangeContaining,
  resolveInstant,
  toSafeAmount,
  weekRangeContaining,
  zonedDateToInstant
} from './timezone.server';

export interface GetAnalyticsParams {
  userId: string;
  timeZone: string;
  // Optional pin for "current" (defaults to the server clock); see
  // GetOverviewParams.at.
  at?: string;
}

export interface WeeklyTrendBucket {
  // ISO instant of the week's Monday 00:00 in `timeZone`.
  weekStartISO: string;
  incomeIdr: number;
  expenseIdr: number;
}

export interface CategoryBreakdownRow {
  categoryId: string | null;
  name: string;
  icon: string;
  color: string;
  totalIdr: number;
}

export interface GetAnalyticsResult {
  weeklyTrend: WeeklyTrendBucket[];
  weekdayExpenseTotalsIdr: number[];
  cashflow: { current: OverviewPeriod; previous: OverviewPeriod };
  categoryBreakdown: CategoryBreakdownRow[];
}

const TREND_WEEKS = 8;

// Weekly income/expense for the 8 Monday-started weeks ending with
// the week containing `at` (plan Task 11). This deliberately
// re-anchors mobile's TrendChart, whose 7-day buckets end at the
// selected month end instead of starting on Monday; the Monday
// alignment matches the plan and the Mon-first weekday chart.
// Transfers fall in neither bucket. Bucket assignment compares
// instants against each week's [Monday, next Monday) range in
// `timeZone`, so DST-shortened weeks stay correct.
const getWeeklyTrend = async (db: Db, userId: string, timeZone: string, at: Date) => {
  const currentWeek = weekRangeContaining(at, timeZone);
  const weeks = Array.from({ length: TREND_WEEKS }, (_, index) => {
    const startDate = addCalendarDays(currentWeek.startDate, -7 * (TREND_WEEKS - 1 - index));
    return {
      start: zonedDateToInstant(startDate, timeZone),
      end: zonedDateToInstant(addCalendarDays(startDate, 7), timeZone),
      incomeIdr: 0,
      expenseIdr: 0
    };
  });

  const rows = await db
    .select({
      amount: transactions.amount,
      type: transactions.type,
      transactionDate: transactions.transactionDate
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        inArray(transactions.type, ['income', 'expense']),
        gte(transactions.transactionDate, weeks[0]?.start as Date),
        lt(transactions.transactionDate, currentWeek.end)
      )
    );

  for (const row of rows) {
    const time = new Date(row.transactionDate).getTime();
    const bucket = weeks.find(
      (candidate) => time >= candidate.start.getTime() && time < candidate.end.getTime()
    );
    if (!bucket) {
      continue;
    }
    if (row.type === 'income') {
      bucket.incomeIdr += row.amount;
    } else if (row.type === 'expense') {
      bucket.expenseIdr += row.amount;
    }
  }

  return weeks.map((week) => ({
    weekStartISO: week.start.toISOString(),
    incomeIdr: toSafeAmount(week.incomeIdr, 'weekly income'),
    expenseIdr: toSafeAmount(week.expenseIdr, 'weekly expense')
  }));
};

// Expense totals per weekday, Monday first, for the calendar month
// containing `at` in `timeZone` — the server twin of mobile's
// WeekdayChart (getTransactionsByMonth + (getDay() + 6) % 7,
// expense rows only).
const getWeekdayExpenseTotals = async (db: Db, userId: string, timeZone: string, at: Date) => {
  const range = monthRangeContaining(at, timeZone);
  const rows = await db
    .select({ amount: transactions.amount, transactionDate: transactions.transactionDate })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'expense'),
        gte(transactions.transactionDate, range.start),
        lt(transactions.transactionDate, range.end)
      )
    );

  const totals = Array.from({ length: 7 }, () => 0);
  for (const row of rows) {
    const zonedDate = getZonedCalendarDate(new Date(row.transactionDate), timeZone);
    totals[mondayIndexOfCalendarDate(zonedDate)] =
      (totals[mondayIndexOfCalendarDate(zonedDate)] ?? 0) + row.amount;
  }
  return totals.map((total) => toSafeAmount(total, 'weekday expense'));
};

// Expense-only breakdown for the current month, built from expense
// categories (mobile getCategories LEFT JOINs starting at Categories
// and Analytics keeps expense categories with total > 0). Choice
// documented per plan: expense transactions with categoryId NULL
// never appear here — exactly mobile's donut behavior, where
// uncategorized spending is invisible in the breakdown while still
// counting in cashflow and weekday totals. The nullable categoryId
// in the row type is kept from the plan interface; under this
// mirroring it is never null in practice. Rows sort by totalIdr
// DESC, then name, then id, for a deterministic legend.
const getCategoryBreakdown = async (db: Db, userId: string, timeZone: string, at: Date) => {
  const range = monthRangeContaining(at, timeZone);
  const rows = await db
    .select({
      categoryId: categories.id,
      name: categories.name,
      icon: categories.icon,
      color: categories.color,
      totalIdr: sql`coalesce(sum(${transactions.amount}), 0)`
    })
    .from(transactions)
    .innerJoin(
      categories,
      and(
        eq(transactions.userId, categories.userId),
        eq(transactions.categoryId, categories.id),
        eq(categories.type, 'expense')
      )
    )
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'expense'),
        gte(transactions.transactionDate, range.start),
        lt(transactions.transactionDate, range.end)
      )
    )
    .groupBy(categories.id, categories.name, categories.icon, categories.color);

  return rows
    .map((row) => ({
      categoryId: row.categoryId as string | null,
      name: row.name,
      icon: row.icon,
      color: row.color,
      totalIdr: toSafeAmount(row.totalIdr, 'category breakdown')
    }))
    .filter((row) => row.totalIdr > 0)
    .sort(
      (a, b) =>
        b.totalIdr - a.totalIdr ||
        (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) ||
        String(a.categoryId).localeCompare(String(b.categoryId))
    );
};

export const getAnalytics = async (
  db: Db,
  params: GetAnalyticsParams
): Promise<GetAnalyticsResult> => {
  assertValidTimeZone(params.timeZone);
  const at = resolveInstant(params.at);
  const currentRange = monthRangeContaining(at, params.timeZone);
  const previousRange = previousMonthRangeContaining(at, params.timeZone);

  const [weeklyTrend, weekdayExpenseTotalsIdr, current, previous, categoryBreakdown] =
    await Promise.all([
      getWeeklyTrend(db, params.userId, params.timeZone, at),
      getWeekdayExpenseTotals(db, params.userId, params.timeZone, at),
      getPeriodCashflow(db, params.userId, currentRange),
      getPeriodCashflow(db, params.userId, previousRange),
      getCategoryBreakdown(db, params.userId, params.timeZone, at)
    ]);

  return {
    weeklyTrend,
    weekdayExpenseTotalsIdr,
    cashflow: { current, previous },
    categoryBreakdown
  };
};
