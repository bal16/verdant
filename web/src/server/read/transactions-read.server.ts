import { and, desc, eq, gte, ilike, lt, lte, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { Db } from '../db/client.server';
import { categories, transactions, wallets } from '../db/schema';
import {
  assertValidTimeZone,
  calendarMonthRange,
  escapeLikeLiteral,
  parseInstant,
  parseMonthParam
} from './timezone.server';

export interface ListTransactionsParams {
  userId: string;
  timeZone: string;
  // YYYY-MM calendar month in `timeZone`.
  month?: string;
  // Exact instants with gte/lte semantics (the operators mobile's
  // dateFrom/dateTo filters use; the server contract takes instants,
  // so the caller encodes any intended day boundaries and the server
  // never widens them).
  dateFromISO?: string;
  dateToISO?: string;
  // Matches source OR target wallet, mirroring mobile's wallet filter.
  walletId?: string;
  categoryId?: string;
  type?: string;
  // Case-insensitive substring match on notes; %, _ and \ are literal.
  search?: string;
  page: number;
  pageSize: number;
}

export interface TransactionReadRow {
  id: string;
  walletName: string;
  // Raw FK value (null preserved for uncategorized rows), carried
  // alongside the joined display fields.
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  type: string;
  targetWalletName: string | null;
  amountIdr: number;
  notes: string | null;
  transactionDateISO: string;
}

export interface ListTransactionsResult {
  rows: TransactionReadRow[];
  total: number;
}

const TRANSACTION_TYPES = ['income', 'expense', 'transfer'] as const;

// Pagination is clamped, not rejected (same posture as the pull
// limiter): page floors to >= 1, pageSize floors into [1, 100] with
// non-finite input falling back to 20. Documented here because the
// plan leaves validation style open.
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const normalizePage = (page: number): number => {
  const floored = Math.floor(page);
  return Number.isFinite(floored) && floored >= 1 ? floored : 1;
};

const normalizePageSize = (pageSize: number): number => {
  const floored = Math.floor(pageSize);
  if (!Number.isFinite(floored)) {
    return DEFAULT_PAGE_SIZE;
  }
  return Math.min(MAX_PAGE_SIZE, Math.max(1, floored));
};

// User-scoped transaction listing for the dashboard table. Every
// join is composite on (userId, id), so a transaction can only ever
// resolve wallet/category names owned by the same user. Order is
// transactionDate DESC, id DESC (mobile's cursor order); `total`
// counts the same filters without pagination.
export const listTransactions = async (
  db: Db,
  params: ListTransactionsParams
): Promise<ListTransactionsResult> => {
  assertValidTimeZone(params.timeZone);

  const conditions: SQL[] = [eq(transactions.userId, params.userId)];

  if (params.month !== undefined) {
    const { year, month } = parseMonthParam(params.month);
    const range = calendarMonthRange(year, month, params.timeZone);
    conditions.push(
      gte(transactions.transactionDate, range.start),
      lt(transactions.transactionDate, range.end)
    );
  }
  if (params.dateFromISO !== undefined) {
    conditions.push(
      gte(transactions.transactionDate, parseInstant(params.dateFromISO, 'dateFromISO'))
    );
  }
  if (params.dateToISO !== undefined) {
    conditions.push(lte(transactions.transactionDate, parseInstant(params.dateToISO, 'dateToISO')));
  }
  if (params.walletId !== undefined) {
    conditions.push(
      or(
        eq(transactions.walletId, params.walletId),
        eq(transactions.targetWalletId, params.walletId)
      ) as SQL
    );
  }
  if (params.categoryId !== undefined) {
    conditions.push(eq(transactions.categoryId, params.categoryId));
  }
  if (params.type !== undefined) {
    if (!(TRANSACTION_TYPES as readonly string[]).includes(params.type)) {
      throw new Error(
        `Invalid type filter "${params.type}": expected one of ${TRANSACTION_TYPES.join(', ')}.`
      );
    }
    conditions.push(eq(transactions.type, params.type as (typeof TRANSACTION_TYPES)[number]));
  }
  if (params.search !== undefined && params.search !== '') {
    // ilike() binds the pattern as a parameter (no SQL injection via
    // search text); escaping makes %, _ and \ literal characters.
    conditions.push(ilike(transactions.notes, `%${escapeLikeLiteral(params.search)}%`));
  }

  const whereClause = and(...conditions);
  const page = normalizePage(params.page);
  const pageSize = normalizePageSize(params.pageSize);
  const targetWallets = alias(wallets, 'target_wallets');

  const [countRows, rows] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(transactions)
      .where(whereClause),
    db
      .select({
        id: transactions.id,
        walletName: wallets.name,
        categoryId: transactions.categoryId,
        categoryName: categories.name,
        categoryIcon: categories.icon,
        categoryColor: categories.color,
        type: transactions.type,
        targetWalletName: targetWallets.name,
        amountIdr: transactions.amount,
        notes: transactions.notes,
        transactionDate: transactions.transactionDate
      })
      .from(transactions)
      .leftJoin(
        wallets,
        and(eq(transactions.userId, wallets.userId), eq(transactions.walletId, wallets.id))
      )
      .leftJoin(
        categories,
        and(eq(transactions.userId, categories.userId), eq(transactions.categoryId, categories.id))
      )
      .leftJoin(
        targetWallets,
        and(
          eq(transactions.userId, targetWallets.userId),
          eq(transactions.targetWalletId, targetWallets.id)
        )
      )
      .where(whereClause)
      .orderBy(desc(transactions.transactionDate), desc(transactions.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize)
  ]);

  const total = countRows[0]?.total ?? 0;
  if (!Number.isSafeInteger(total)) {
    throw new Error('Unsafe transaction total: expected a safe integer count.');
  }

  return {
    rows: rows.map((row) => ({
      id: row.id,
      // The composite FK guarantees the source wallet exists for this
      // user; the fallback only satisfies the join's nullability.
      walletName: row.walletName ?? '',
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      categoryIcon: row.categoryIcon,
      categoryColor: row.categoryColor,
      type: row.type,
      targetWalletName: row.targetWalletName,
      amountIdr: row.amountIdr,
      notes: row.notes,
      transactionDateISO: new Date(row.transactionDate).toISOString()
    })),
    total
  };
};
