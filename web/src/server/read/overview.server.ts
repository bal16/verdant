import { and, asc, eq, gte, lt, sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { transactions, wallets } from '../db/schema';
import {
  assertValidTimeZone,
  calendarMonthRange,
  getZonedCalendarDate,
  previousMonthRangeContaining,
  resolveInstant,
  toSafeAmount,
  type DateRange
} from './timezone.server';

export interface GetOverviewParams {
  userId: string;
  timeZone: string;
  // Optional pin for "current" (defaults to the server clock). The
  // plan signature is {userId, timeZone}; `at` only makes the current
  // period deterministic for tests and Task 12's now injection.
  at?: string;
}

export interface OverviewPeriod {
  incomeIdr: number;
  expenseIdr: number;
  netIdr: number;
}

export interface OverviewWallet {
  id: string;
  name: string;
  type: string;
  icon: string;
  balanceIdr: number;
}

export interface GetOverviewResult {
  totalBalanceIdr: number;
  wallets: OverviewWallet[];
  currentPeriod: OverviewPeriod;
  previousPeriod: OverviewPeriod;
}

const assertSafePeriod = (label: string, incomeIdr: number, expenseIdr: number): OverviewPeriod => {
  const netIdr = incomeIdr - expenseIdr;
  if (!Number.isSafeInteger(netIdr)) {
    throw new Error(`Unsafe ${label} net amount: expected a safe integer IDR value.`);
  }
  return { incomeIdr, expenseIdr, netIdr };
};

// Income/expense sums over one half-open range for one user.
// Transfers count as neither income nor expense (mobile cashflow
// parity). Exported for reuse by analytics.server.ts so overview
// and analytics cashflow can never disagree.
export const getPeriodCashflow = async (
  db: Db,
  userId: string,
  range: DateRange
): Promise<OverviewPeriod> => {
  const [row] = await db
    .select({
      incomeIdr: sql`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} end), 0)`,
      expenseIdr: sql`coalesce(sum(case when ${transactions.type} = 'expense' then ${transactions.amount} end), 0)`
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        gte(transactions.transactionDate, range.start),
        lt(transactions.transactionDate, range.end)
      )
    );
  return assertSafePeriod(
    'period',
    toSafeAmount(row?.incomeIdr, 'period income'),
    toSafeAmount(row?.expenseIdr, 'period expense')
  );
};

// Total stored balance plus the current and previous calendar months
// (in `timeZone`) around `at`. Wallet order is creation order
// (createdAt, then id) for a deterministic listing; the total is the
// sum of the stored denormalized balance column, exactly the number
// the mobile dashboard aggregates over its wallets.
export const getOverview = async (
  db: Db,
  params: GetOverviewParams
): Promise<GetOverviewResult> => {
  assertValidTimeZone(params.timeZone);
  const at = resolveInstant(params.at);
  const zoned = getZonedCalendarDate(at, params.timeZone);
  const currentRange = calendarMonthRange(zoned.year, zoned.month, params.timeZone);
  const previousRange = previousMonthRangeContaining(at, params.timeZone);

  const [walletRows, currentPeriod, previousPeriod] = await Promise.all([
    db
      .select({
        id: wallets.id,
        name: wallets.name,
        type: wallets.type,
        icon: wallets.icon,
        balanceIdr: wallets.balance
      })
      .from(wallets)
      .where(eq(wallets.userId, params.userId))
      .orderBy(asc(wallets.createdAt), asc(wallets.id)),
    getPeriodCashflow(db, params.userId, currentRange),
    getPeriodCashflow(db, params.userId, previousRange)
  ]);

  const walletList = walletRows.map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    icon: row.icon,
    balanceIdr: toSafeAmount(row.balanceIdr, 'wallet balance')
  }));
  const totalBalanceIdr = walletList.reduce((sum, wallet) => sum + wallet.balanceIdr, 0);
  if (!Number.isSafeInteger(totalBalanceIdr)) {
    throw new Error('Unsafe total balance amount: expected a safe integer IDR value.');
  }

  return { totalBalanceIdr, wallets: walletList, currentPeriod, previousPeriod };
};
