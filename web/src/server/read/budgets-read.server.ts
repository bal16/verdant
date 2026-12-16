import { and, asc, eq, gte, lt, lte, sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { budgets, categories, transactions } from '../db/schema';
import {
  assertValidTimeZone,
  monthRangeContaining,
  parseInstant,
  toSafeAmount
} from './timezone.server';

export interface ListBudgetsProgressParams {
  userId: string;
  timeZone: string;
  nowISO: string;
}

export type BudgetProgressStatus = 'under' | 'near' | 'over';

export interface BudgetProgressRow {
  id: string;
  categoryId: string;
  categoryName: string;
  period: string;
  amountIdr: number;
  spentIdr: number;
  // Uncapped spent/amount*100 (no rounding; presentation formats it).
  percent: number;
  status: BudgetProgressStatus;
}

// Mobile meter constants, copied from components/budgets/
// budget-card.tsx: a 10-segment meter whose first 7 segments are
// primary-colored and whose remaining segments are warning-colored.
// Segment 8 only fills when percent > 70, so the near-limit zone is
// (70, 100]; over-budget is spent > amount (remaining < 0), which
// leaves exactly 100% as 'near', not 'over'.
const METER_SEGMENTS = 10;
const METER_PRIMARY_SEGMENTS = 7;
const NEAR_LIMIT_PERCENT = (METER_PRIMARY_SEGMENTS / METER_SEGMENTS) * 100;

const statusFor = (spentIdr: number, amountIdr: number): BudgetProgressStatus => {
  if (spentIdr > amountIdr) {
    return 'over';
  }
  if (amountIdr > 0 && (spentIdr / amountIdr) * 100 > NEAR_LIMIT_PERCENT) {
    return 'near';
  }
  return 'under';
};

// Per-budget progress mirroring mobile's budget.service.ts getBudgets
// exactly: spent sums ONLY expense transactions of the budget's
// category inside the budget's STORED [startDate, endDate] window
// (gte/lte, inclusive). The stored window is the period window the
// mobile sheet computed at creation/edit time (daily = that day,
// weekly = Mon-Sun, monthly = calendar month, in device-local
// time); the service never recomputes it from `period`, so a budget
// keeps showing its own window's spending on web and mobile alike.
// `nowISO`/`timeZone` instead scope the LISTING the way mobile's
// BudgetsView does: only budgets whose stored window overlaps the
// calendar month containing nowISO in `timeZone` are returned.
export const listBudgetsProgress = async (
  db: Db,
  params: ListBudgetsProgressParams
): Promise<BudgetProgressRow[]> => {
  assertValidTimeZone(params.timeZone);
  const now = parseInstant(params.nowISO, 'nowISO');
  const listingMonth = monthRangeContaining(now, params.timeZone);

  const rows = await db
    .select({
      id: budgets.id,
      categoryId: budgets.categoryId,
      categoryName: categories.name,
      period: budgets.period,
      amountIdr: budgets.amount,
      spentIdr: sql`coalesce(sum(${transactions.amount}), 0)`
    })
    .from(budgets)
    .leftJoin(
      categories,
      and(eq(budgets.userId, categories.userId), eq(budgets.categoryId, categories.id))
    )
    .leftJoin(
      transactions,
      and(
        eq(transactions.userId, budgets.userId),
        eq(transactions.categoryId, budgets.categoryId),
        eq(transactions.type, 'expense'),
        gte(transactions.transactionDate, budgets.startDate),
        lte(transactions.transactionDate, budgets.endDate)
      )
    )
    .where(
      and(
        eq(budgets.userId, params.userId),
        lt(budgets.startDate, listingMonth.end),
        gte(budgets.endDate, listingMonth.start)
      )
    )
    .groupBy(
      budgets.id,
      budgets.categoryId,
      categories.name,
      budgets.period,
      budgets.amount,
      budgets.startDate,
      budgets.endDate,
      budgets.createdAt
    )
    .orderBy(asc(budgets.createdAt), asc(budgets.id));

  return rows.map((row) => {
    const amountIdr = toSafeAmount(row.amountIdr, 'budget amount');
    const spentIdr = toSafeAmount(row.spentIdr, 'budget spent');
    return {
      id: row.id,
      categoryId: row.categoryId,
      categoryName: row.categoryName ?? '',
      period: row.period,
      amountIdr,
      spentIdr,
      // Mobile returns 0% for a zero limit (budget.service.ts and
      // budget-card.tsx apply the same guard); status still follows
      // spent > amount below.
      percent: amountIdr > 0 ? (spentIdr / amountIdr) * 100 : 0,
      status: statusFor(spentIdr, amountIdr)
    };
  });
};
