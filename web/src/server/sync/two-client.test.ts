import { and, eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import { applySyncPush } from './apply-push.server';
import { getSyncPull } from './pull.server';
import { syncPayloadSchema, type SyncPayload } from './sync-contract';

// Failing-first is not applicable here: this drill is written against
// the already-implemented push/pull services and pins their existing
// end-to-end behavior with two simulated devices of one user.
//
// HONEST BOUNDARY: the mobile local merge (SQLite `importSyncData`,
// Tasks 6/9-mobile/10) is deferred-scope and is NOT exercised here.
// Instead each simulated device applies pull payloads into in-memory
// views with the same semantics (tombstones delete, records upsert
// under LWW against local tombstones), and convergence is asserted
// from those payload views plus direct DB rows. Payloads are
// JSON-round-tripped and re-parsed through `syncPayloadSchema` on
// every page, simulating the HTTP wire the deferred mobile client
// will consume.

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;
const userId = `two-client-test-${userSuffix}`;

const DEVICE_A = 'device-a';
const DEVICE_B = 'device-b';

const CATEGORY_EXPENSE = `tc-cat-food-${userSuffix}`;
const CATEGORY_INCOME = `tc-cat-salary-${userSuffix}`;
const WALLET_MAIN = `tc-wallet-main-${userSuffix}`;
const WALLET_SAVINGS = `tc-wallet-savings-${userSuffix}`;
const BUDGET_ID = `tc-budget-${userSuffix}`;
const TX_INCOME = `tc-tx-income-${userSuffix}`;
const TX_EXPENSE = `tc-tx-expense-${userSuffix}`;
const TX_TRANSFER = `tc-tx-transfer-${userSuffix}`;

// Small page size on purpose: every pull below walks nextCursor
// across multiple pages instead of landing the whole user in one.
const PULL_LIMIT = 3;

// Client-clock timestamps (LWW arbitration is by these, never by
// serverRevision). Initial rows @1000; conflict edits @2000/@3000
// and @4000/@5000; delete @6000; stale resurrect attempt @5500;
// winning resurrect @7000.
const T = {
  initial: 1000,
  conflictA: 2000,
  conflictB: 3000,
  conflict2A: 4000,
  conflict2B: 5000,
  staleEdit: 5500,
  deletedAt: 6000,
  resurrect: 7000
} as const;

const MAIN_INITIAL = 100000;
const SAVINGS_INITIAL = 50000;
const INCOME_AMOUNT = 75000;
const EXPENSE_AMOUNT = 20000;
const TRANSFER_AMOUNT = 30000;
const RESURRECTED_EXPENSE_AMOUNT = 22000;

type CategoryRow = SyncPayload['categories'][number];
type WalletRow = SyncPayload['wallets'][number];
type BudgetRow = SyncPayload['budgets'][number];
type TransactionRow = SyncPayload['transactions'][number];
type TombstoneRow = SyncPayload['tombstones'][number];

interface SimulatedDevice {
  deviceId: string;
  // The ONLY advancement state a device may keep: the nextCursor of
  // the last accepted pull page. Pages are never re-derived from
  // headRevision.
  cursor: number;
  categories: Map<string, CategoryRow>;
  wallets: Map<string, WalletRow>;
  budgets: Map<string, BudgetRow>;
  transactions: Map<string, TransactionRow>;
  tombstones: Map<string, TombstoneRow>;
}

const makeDevice = (deviceId: string): SimulatedDevice => ({
  deviceId,
  cursor: 0,
  categories: new Map(),
  wallets: new Map(),
  budgets: new Map(),
  transactions: new Map(),
  tombstones: new Map()
});

// ES2022 lib has no Array#toSorted(); sort a fresh array instead.
const sorted = <T>(values: Iterable<T>, compare?: (a: T, b: T) => number): T[] => {
  // oxlint-disable-next-line unicorn/no-array-sort -- ES2022 lib: toSorted is unavailable
  return [...values].sort(compare);
};

// Payload-level device apply (see boundary note at the top): a
// tombstone deletes the local record and is kept; a record newer
// than a local tombstone clears it and upserts; a record at or
// older than the tombstone is ignored.
const applyPayload = (device: SimulatedDevice, payload: SyncPayload) => {
  for (const tombstone of payload.tombstones) {
    device.transactions.delete(tombstone.id);
    device.budgets.delete(tombstone.id);
    device.wallets.delete(tombstone.id);
    device.categories.delete(tombstone.id);
    device.tombstones.set(tombstone.id, tombstone);
  }
  const upsert = <R extends { id: string; updatedAt: Date }>(map: Map<string, R>, row: R) => {
    const tombstone = device.tombstones.get(row.id);
    if (tombstone && row.updatedAt.getTime() <= tombstone.deletedAt.getTime()) {
      return;
    }
    device.tombstones.delete(row.id);
    map.set(row.id, row);
  };
  for (const row of payload.categories) {
    upsert(device.categories, row);
  }
  for (const row of payload.wallets) {
    upsert(device.wallets, row);
  }
  for (const row of payload.budgets) {
    upsert(device.budgets, row);
  }
  for (const row of payload.transactions) {
    upsert(device.transactions, row);
  }
};

const txSignatureOf = (device: SimulatedDevice): string[] =>
  sorted(
    [...device.transactions.values()].map(
      (tx) => `${tx.id}@${tx.updatedAt.getTime()}:${tx.amount}:${tx.type}`
    )
  );

// Same keys and same rows on both sides of a convergence check.
const expectMapsEqual = <T>(a: Map<string, T>, b: Map<string, T>) => {
  const keys = sorted(a.keys());
  expect(keys).toEqual(sorted(b.keys()));
  for (const key of keys) {
    expect(a.get(key)).toEqual(b.get(key));
  }
};

const makePayload = (partial: Record<string, unknown> = {}): SyncPayload =>
  syncPayloadSchema.parse({
    tombstones: [],
    categories: [],
    wallets: [],
    budgets: [],
    transactions: [],
    ...partial
  });

const emptyRecordArrays = () => ({
  tombstones: [] as never[],
  categories: [] as never[],
  wallets: [] as never[],
  budgets: [] as never[],
  transactions: [] as never[]
});

const categoryItem = (
  id: string,
  name: string,
  type: 'income' | 'expense',
  updatedAtMs: number
): CategoryRow =>
  syncPayloadSchema.parse({
    ...emptyRecordArrays(),
    categories: [
      {
        id,
        name,
        type,
        icon: 'fast-food-outline',
        color: '#f43f5e',
        createdAt: new Date(500),
        updatedAt: new Date(updatedAtMs)
      }
    ]
  }).categories[0] as CategoryRow;

const walletItem = (
  id: string,
  name: string,
  initialBalance: number,
  balance: number,
  updatedAtMs: number
): WalletRow =>
  syncPayloadSchema.parse({
    ...emptyRecordArrays(),
    wallets: [
      {
        id,
        name,
        type: 'cash',
        icon: 'wallet-outline',
        balance,
        initialBalance,
        createdAt: new Date(500),
        updatedAt: new Date(updatedAtMs)
      }
    ]
  }).wallets[0] as WalletRow;

const txItem = (row: {
  id: string;
  walletId: string;
  categoryId: string | null;
  amount: number;
  type: 'income' | 'expense' | 'transfer';
  targetWalletId: string | null;
  notes: string | null;
  updatedAtMs: number;
}): TransactionRow =>
  syncPayloadSchema.parse({
    ...emptyRecordArrays(),
    transactions: [
      {
        id: row.id,
        walletId: row.walletId,
        categoryId: row.categoryId,
        amount: row.amount,
        type: row.type,
        targetWalletId: row.targetWalletId,
        notes: row.notes,
        transactionDate: new Date(1500),
        syncedAt: null,
        createdAt: new Date(500),
        updatedAt: new Date(row.updatedAtMs)
      }
    ]
  }).transactions[0] as TransactionRow;

const budgetRow = (): BudgetRow =>
  syncPayloadSchema.parse({
    ...emptyRecordArrays(),
    budgets: [
      {
        id: BUDGET_ID,
        categoryId: CATEGORY_EXPENSE,
        amount: 300000,
        period: 'monthly',
        startDate: new Date(0),
        endDate: new Date(2592000000),
        createdAt: new Date(500),
        updatedAt: new Date(T.initial)
      }
    ]
  }).budgets[0] as BudgetRow;

describe.skipIf(!testDatabaseUrl)('two-client convergence drill (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  const deviceA = makeDevice(DEVICE_A);
  const deviceB = makeDevice(DEVICE_B);

  const getDbWallet = async (id: string) => {
    const [row] = await db
      .select()
      .from(schema.wallets)
      .where(and(eq(schema.wallets.userId, userId), eq(schema.wallets.id, id)));
    return row;
  };

  const getDbTransaction = async (id: string) => {
    const [row] = await db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.userId, userId), eq(schema.transactions.id, id)));
    return row;
  };

  const getDbTombstone = async (id: string) => {
    const [row] = await db
      .select()
      .from(schema.tombstones)
      .where(and(eq(schema.tombstones.userId, userId), eq(schema.tombstones.id, id)));
    return row;
  };

  // Hand-computed from initialBalance + surviving transaction rows;
  // recalculation at push must land exactly here after every round.
  const expectBalances = async (mainExpected: number, savingsExpected: number) => {
    expect((await getDbWallet(WALLET_MAIN))?.balance).toBe(mainExpected);
    expect((await getDbWallet(WALLET_SAVINGS))?.balance).toBe(savingsExpected);
  };

  interface PullRoundResult {
    pages: SyncPayload[];
    delivered: SyncPayload;
  }

  // Drives one device through pull pages until hasMore=false,
  // tracking ONLY nextCursor. Every page is JSON-round-tripped and
  // re-parsed through the contract schema (wire simulation), then
  // applied to the device view. Finishes by proving cursor
  // discipline: an immediate second pull is empty, hasMore=false,
  // and nextCursor is unchanged.
  const pullAll = async (device: SimulatedDevice): Promise<PullRoundResult> => {
    const pages: SyncPayload[] = [];
    for (let guard = 0; guard < 50; guard += 1) {
      const page = await getSyncPull(db, {
        userId,
        sinceRevision: device.cursor,
        limit: PULL_LIMIT
      });
      const reparsed = syncPayloadSchema.parse(JSON.parse(JSON.stringify(page.changes)));
      pages.push(reparsed);
      applyPayload(device, reparsed);
      device.cursor = page.nextCursor;
      if (!page.hasMore) {
        const settled = await getSyncPull(db, {
          userId,
          sinceRevision: device.cursor,
          limit: PULL_LIMIT
        });
        expect(settled.changes).toEqual({
          tombstones: [],
          categories: [],
          wallets: [],
          budgets: [],
          transactions: []
        });
        expect(settled.hasMore).toBe(false);
        expect(settled.nextCursor).toBe(device.cursor);
        const delivered: SyncPayload = {
          tombstones: pages.flatMap((p) => p.tombstones),
          categories: pages.flatMap((p) => p.categories),
          wallets: pages.flatMap((p) => p.wallets),
          budgets: pages.flatMap((p) => p.budgets),
          transactions: pages.flatMap((p) => p.transactions)
        };
        return { pages, delivered };
      }
    }
    throw new Error(`pullAll for ${device.deviceId} did not settle within 50 pages`);
  };

  // Fresh from-0 pull aggregation (diagnostic only; does not move
  // either device cursor) used to compare A-side and B-side pull
  // snapshots of the same server state.
  const pullFromZero = async (): Promise<{ txSignature: string[]; tombstoneIds: string[] }> => {
    let cursor = 0;
    const transactions: TransactionRow[] = [];
    const tombstoneIds: string[] = [];
    for (let guard = 0; guard < 50; guard += 1) {
      const page = await getSyncPull(db, { userId, sinceRevision: cursor, limit: PULL_LIMIT });
      const reparsed = syncPayloadSchema.parse(JSON.parse(JSON.stringify(page.changes)));
      transactions.push(...reparsed.transactions);
      tombstoneIds.push(...reparsed.tombstones.map((t) => t.id));
      cursor = page.nextCursor;
      if (!page.hasMore) {
        break;
      }
      if (guard === 49) {
        throw new Error('pullFromZero did not settle within 50 pages');
      }
    }
    return {
      txSignature: sorted(
        transactions.map((tx) => `${tx.id}@${tx.updatedAt.getTime()}:${tx.amount}:${tx.type}`)
      ),
      tombstoneIds: sorted(tombstoneIds)
    };
  };

  const expectViewsConverged = () => {
    expect(txSignatureOf(deviceA)).toEqual(txSignatureOf(deviceB));
    expect(sorted(deviceA.tombstones.keys())).toEqual(sorted(deviceB.tombstones.keys()));
    expectMapsEqual(deviceA.categories, deviceB.categories);
    expectMapsEqual(deviceA.budgets, deviceB.budgets);
    for (const walletId of [WALLET_MAIN, WALLET_SAVINGS]) {
      const a = deviceA.wallets.get(walletId);
      const b = deviceB.wallets.get(walletId);
      expect(a?.name).toBe(b?.name);
      expect(a?.updatedAt.getTime()).toBe(b?.updatedAt.getTime());
    }
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
    await db.insert(schema.authUser).values({
      id: userId,
      name: 'Two Client Test',
      email: `${userId}@example.invalid`
    });
  });

  afterAll(async () => {
    await pool.query('delete from "user" where id = $1', [userId]);
    await pool.end();
  });

  it('device A pushes the initial dataset; device B pulls from 0 and receives every row exactly once', async () => {
    const initial = makePayload({
      categories: [
        categoryItem(CATEGORY_EXPENSE, 'Food', 'expense', T.initial),
        categoryItem(CATEGORY_INCOME, 'Salary', 'income', T.initial)
      ],
      wallets: [
        walletItem(WALLET_MAIN, 'Main', MAIN_INITIAL, 999999, T.initial),
        walletItem(WALLET_SAVINGS, 'Savings', SAVINGS_INITIAL, 999999, T.initial)
      ],
      budgets: [budgetRow()],
      transactions: [
        txItem({
          id: TX_INCOME,
          walletId: WALLET_MAIN,
          categoryId: CATEGORY_INCOME,
          amount: INCOME_AMOUNT,
          type: 'income',
          targetWalletId: null,
          notes: 'payday',
          updatedAtMs: T.initial
        }),
        txItem({
          id: TX_EXPENSE,
          walletId: WALLET_MAIN,
          categoryId: CATEGORY_EXPENSE,
          amount: EXPENSE_AMOUNT,
          type: 'expense',
          targetWalletId: null,
          notes: 'groceries',
          updatedAtMs: T.initial
        }),
        txItem({
          id: TX_TRANSFER,
          walletId: WALLET_MAIN,
          categoryId: null,
          amount: TRANSFER_AMOUNT,
          type: 'transfer',
          targetWalletId: WALLET_SAVINGS,
          notes: 'save up',
          updatedAtMs: T.initial
        })
      ]
    });

    const pushed = await applySyncPush(db, { userId, deviceId: DEVICE_A, changes: initial });
    expect(pushed.revision).toBeGreaterThan(0);
    expect(pushed.applied).toBe(8);
    expect(pushed.skipped).toBe(0);

    // Hand-computed: main = 100000 + 75000 income - 20000 expense
    // - 30000 transfer-out = 125000; savings = 50000 + 30000 = 80000.
    // The pushed balance 999999 must be overwritten by recalculation.
    await expectBalances(125000, 80000);

    // A pulls its own push back (its cursor is still 0).
    await pullAll(deviceA);
    expect(txSignatureOf(deviceA)).toHaveLength(3);

    // B pulls since=0 across pages (limit 3, 8 rows): every A row
    // exactly once, with expected ids and amounts in the payloads.
    const roundB = await pullAll(deviceB);
    expect(roundB.pages.length).toBeGreaterThan(1);
    expect(sorted(roundB.delivered.categories.map((r) => r.id))).toEqual(
      sorted([CATEGORY_EXPENSE, CATEGORY_INCOME])
    );
    expect(sorted(roundB.delivered.wallets.map((r) => r.id))).toEqual(
      sorted([WALLET_MAIN, WALLET_SAVINGS])
    );
    expect(roundB.delivered.budgets.map((r) => r.id)).toEqual([BUDGET_ID]);
    expect(sorted(roundB.delivered.transactions.map((r) => r.id))).toEqual(
      sorted([TX_EXPENSE, TX_INCOME, TX_TRANSFER])
    );
    expect(
      sorted(
        roundB.delivered.transactions.map((r) => r.amount),
        (x, y) => x - y
      )
    ).toEqual(sorted([EXPENSE_AMOUNT, TRANSFER_AMOUNT, INCOME_AMOUNT], (x, y) => x - y));
    expect(roundB.delivered.tombstones).toEqual([]);
    // Exactly-once across pages per table (pullAll applied pages in
    // order; duplicates would show up here).
    for (const rows of [
      roundB.delivered.categories,
      roundB.delivered.wallets,
      roundB.delivered.budgets,
      roundB.delivered.transactions
    ]) {
      const ids = rows.map((r) => r.id);
      expect(new Set(ids).size).toBe(ids.length);
    }

    expectViewsConverged();
    await expectBalances(125000, 80000);

    // Independent A-side vs B-side from-0 pull snapshots agree.
    const fromZeroA = await pullFromZero();
    const fromZeroB = await pullFromZero();
    expect(fromZeroA).toEqual(fromZeroB);
    expect(fromZeroA.txSignature).toEqual(txSignatureOf(deviceA));
  });

  it('offline wallet-name conflict converges to the newer edit in both push orders', async () => {
    // Order 1: A pushes @T.conflictA first, B pushes @T.conflictB second.
    const aEditMain = makePayload({
      wallets: [walletItem(WALLET_MAIN, 'Main (A offline)', MAIN_INITIAL, 125000, T.conflictA)]
    });
    const bEditMain = makePayload({
      wallets: [walletItem(WALLET_MAIN, 'Main (B offline)', MAIN_INITIAL, 125000, T.conflictB)]
    });
    const firstA = await applySyncPush(db, { userId, deviceId: DEVICE_A, changes: aEditMain });
    expect(firstA.applied).toBe(1);
    const firstB = await applySyncPush(db, { userId, deviceId: DEVICE_B, changes: bEditMain });
    expect(firstB.applied).toBe(1);
    expect(firstB.revision).toBeGreaterThan(firstA.revision);

    await pullAll(deviceA);
    await pullAll(deviceB);

    expect(deviceA.wallets.get(WALLET_MAIN)?.name).toBe('Main (B offline)');
    expect(deviceB.wallets.get(WALLET_MAIN)?.name).toBe('Main (B offline)');
    expect(deviceA.wallets.get(WALLET_MAIN)?.updatedAt.getTime()).toBe(T.conflictB);
    expect(deviceB.wallets.get(WALLET_MAIN)?.updatedAt.getTime()).toBe(T.conflictB);
    const dbMain = await getDbWallet(WALLET_MAIN);
    expect(dbMain?.name).toBe('Main (B offline)');
    expect(dbMain?.updatedAt.getTime()).toBe(T.conflictB);
    expectViewsConverged();
    await expectBalances(125000, 80000);

    // Order 2 (reverse, on the savings wallet): B pushes its newer
    // edit first; A's older edit pushed second must still lose.
    const bEditSavings = makePayload({
      wallets: [
        walletItem(WALLET_SAVINGS, 'Savings (B offline)', SAVINGS_INITIAL, 80000, T.conflict2B)
      ]
    });
    const aEditSavings = makePayload({
      wallets: [
        walletItem(WALLET_SAVINGS, 'Savings (A offline)', SAVINGS_INITIAL, 80000, T.conflict2A)
      ]
    });
    const secondB = await applySyncPush(db, { userId, deviceId: DEVICE_B, changes: bEditSavings });
    expect(secondB.applied).toBe(1);
    const secondA = await applySyncPush(db, { userId, deviceId: DEVICE_A, changes: aEditSavings });
    expect(secondA.applied).toBe(0);
    expect(secondA.skipped).toBe(1);

    await pullAll(deviceA);
    await pullAll(deviceB);

    expect(deviceA.wallets.get(WALLET_SAVINGS)?.name).toBe('Savings (B offline)');
    expect(deviceB.wallets.get(WALLET_SAVINGS)?.name).toBe('Savings (B offline)');
    expect(deviceA.wallets.get(WALLET_SAVINGS)?.updatedAt.getTime()).toBe(T.conflict2B);
    expect(deviceB.wallets.get(WALLET_SAVINGS)?.updatedAt.getTime()).toBe(T.conflict2B);
    const dbSavings = await getDbWallet(WALLET_SAVINGS);
    expect(dbSavings?.name).toBe('Savings (B offline)');
    expect(dbSavings?.updatedAt.getTime()).toBe(T.conflict2B);
    expectViewsConverged();
    await expectBalances(125000, 80000);
  });

  it('delete propagates as a tombstone; stale edit loses; newer edit resurrects and clears it', async () => {
    // A deletes the expense transaction (tombstone @T.deletedAt).
    const deleted = await applySyncPush(db, {
      userId,
      deviceId: DEVICE_A,
      changes: makePayload({
        tombstones: [
          { id: TX_EXPENSE, tableName: 'transactions', deletedAt: new Date(T.deletedAt) }
        ]
      })
    });
    expect(deleted.applied).toBe(1);
    expect(await getDbTransaction(TX_EXPENSE)).toBeUndefined();
    expect((await getDbTombstone(TX_EXPENSE))?.deletedAt.getTime()).toBe(T.deletedAt);
    // Expense gone: main = 100000 + 75000 - 30000 = 145000.
    await expectBalances(145000, 80000);

    // B pulls and receives the tombstone; A pulls its own delete back.
    const roundB = await pullAll(deviceB);
    expect(roundB.delivered.tombstones.map((t) => t.id)).toContain(TX_EXPENSE);
    expect(roundB.delivered.transactions.map((t) => t.id)).not.toContain(TX_EXPENSE);
    await pullAll(deviceA);
    expect(deviceA.transactions.has(TX_EXPENSE)).toBe(false);
    expect(deviceB.transactions.has(TX_EXPENSE)).toBe(false);
    expect(deviceA.tombstones.has(TX_EXPENSE)).toBe(true);
    expect(deviceB.tombstones.has(TX_EXPENSE)).toBe(true);
    expectViewsConverged();
    await expectBalances(145000, 80000);

    // B re-pushes an OLDER edit of the deleted transaction
    // (updatedAt < deletedAt): the tombstone must win everywhere.
    const stale = await applySyncPush(db, {
      userId,
      deviceId: DEVICE_B,
      changes: makePayload({
        transactions: [
          txItem({
            id: TX_EXPENSE,
            walletId: WALLET_MAIN,
            categoryId: CATEGORY_EXPENSE,
            amount: 21000,
            type: 'expense',
            targetWalletId: null,
            notes: 'stale edit',
            updatedAtMs: T.staleEdit
          })
        ]
      })
    });
    expect(stale.applied).toBe(0);
    expect(stale.skipped).toBe(1);

    await pullAll(deviceA);
    await pullAll(deviceB);
    expect(await getDbTransaction(TX_EXPENSE)).toBeUndefined();
    expect((await getDbTombstone(TX_EXPENSE))?.deletedAt.getTime()).toBe(T.deletedAt);
    expect(deviceA.transactions.has(TX_EXPENSE)).toBe(false);
    expect(deviceB.transactions.has(TX_EXPENSE)).toBe(false);
    expectViewsConverged();
    await expectBalances(145000, 80000);

    // B pushes a NEWER edit (updatedAt > deletedAt): the record
    // resurrects, the tombstone clears, and A receives the row.
    const resurrected = await applySyncPush(db, {
      userId,
      deviceId: DEVICE_B,
      changes: makePayload({
        transactions: [
          txItem({
            id: TX_EXPENSE,
            walletId: WALLET_MAIN,
            categoryId: CATEGORY_EXPENSE,
            amount: RESURRECTED_EXPENSE_AMOUNT,
            type: 'expense',
            targetWalletId: null,
            notes: 'resurrected',
            updatedAtMs: T.resurrect
          })
        ]
      })
    });
    expect(resurrected.applied).toBe(1);
    expect(resurrected.revision).toBeGreaterThan(deleted.revision);

    const dbTx = await getDbTransaction(TX_EXPENSE);
    expect(dbTx?.amount).toBe(RESURRECTED_EXPENSE_AMOUNT);
    expect(dbTx?.updatedAt.getTime()).toBe(T.resurrect);
    expect(await getDbTombstone(TX_EXPENSE)).toBeUndefined();
    // main = 145000 - 22000 resurrected expense = 123000.
    await expectBalances(123000, 80000);

    const roundA = await pullAll(deviceA);
    const matchingA = roundA.delivered.transactions.filter((t) => t.id === TX_EXPENSE);
    expect(matchingA).toHaveLength(1);
    expect(matchingA[0]?.amount).toBe(RESURRECTED_EXPENSE_AMOUNT);
    expect(matchingA[0]?.updatedAt.getTime()).toBe(T.resurrect);
    await pullAll(deviceB);

    expect(deviceA.transactions.get(TX_EXPENSE)?.amount).toBe(RESURRECTED_EXPENSE_AMOUNT);
    expect(deviceB.transactions.get(TX_EXPENSE)?.amount).toBe(RESURRECTED_EXPENSE_AMOUNT);
    expect(deviceA.tombstones.has(TX_EXPENSE)).toBe(false);
    expect(deviceB.tombstones.has(TX_EXPENSE)).toBe(false);
    expectViewsConverged();
    await expectBalances(123000, 80000);

    // Final A-side vs B-side from-0 pull snapshots agree and match
    // both device views (sorted id+updatedAt+amount+type sets).
    const fromZeroA = await pullFromZero();
    const fromZeroB = await pullFromZero();
    expect(fromZeroA).toEqual(fromZeroB);
    expect(fromZeroA.txSignature).toEqual(txSignatureOf(deviceA));
    expect(fromZeroA.tombstoneIds).toEqual([]);
  });
});
