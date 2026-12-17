import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../../db/schema';
import { getAnalytics } from '../../read/analytics.server';
import { listBudgetsProgress } from '../../read/budgets-read.server';
import { listCategories } from '../../read/categories-read.server';
import { getOverview } from '../../read/overview.server';
import { listTransactions } from '../../read/transactions-read.server';
import {
  getRegisteredTool,
  isScopeAllowed,
  registeredTools,
  type McpToolContext
} from '../register-tools.server';
import {
  getAnalyticsTool,
  getOverviewTool,
  listBudgetsProgressTool,
  listCategoriesTool,
  listTransactionsTool,
  listWalletsTool
} from './read-tools';

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;
const userA = `mcp-read-a-${userSuffix}`;
const userB = `mcp-read-b-${userSuffix}`;

const jakarta = 'Asia/Jakarta';
const atFeb = '2026-02-15T12:00:00.000Z';

const walletMain = `wallet-main-${userSuffix}`;
const walletBank = `wallet-bank-${userSuffix}`;
const catFood = `cat-food-${userSuffix}`;
const catSalary = `cat-salary-${userSuffix}`;

const txGroceries = `tx-groceries-${userSuffix}`;
const txGroceriesSecond = `tx-groceries-2-${userSuffix}`;
const txGroceriesOutside = `tx-groceries-out-${userSuffix}`;
const txSalary = `tx-salary-${userSuffix}`;
const txTransfer = `tx-transfer-${userSuffix}`;
const txLunch = `tx-lunch-${userSuffix}`;
const txForeignShared = txGroceries;
const txForeignExtra = `tx-b-extra-${userSuffix}`;
const budgetShared = `budget-shared-${userSuffix}`;
// Only user B's budget carries this amount, so it pins budget isolation even
// if the category join were scoped while the budget query was not.
const BUDGET_FOREIGN_MARKER = '999000';

interface TransactionsPage {
  rows: { id: string; amountIdr: number }[];
  total: number;
}

// Strings that only exist in user B's rows. Every tool's payload is
// stringified once and checked against all of them, so a missing userId
// filter on any query (including joins) fails loudly even though ids are
// shared between the two users.
const FOREIGN_MARKERS = ['B Main', 'B Food', 'B-only groceries', 'B-only snack'];

const collectKeys = (value: unknown, keys: string[] = []): string[] => {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectKeys(item, keys);
    }
  } else if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      keys.push(key);
      collectKeys(nested, keys);
    }
  }
  return keys;
};

const expectSafeOutput = (payload: unknown): void => {
  const text = JSON.stringify(payload);
  for (const marker of FOREIGN_MARKERS) {
    expect(text, marker).not.toContain(marker);
  }
  const keys = new Set(collectKeys(payload));
  expect(keys.has('userId')).toBe(false);
  expect(keys.has('serverRevision')).toBe(false);
};

describe('mcp read tool registry', () => {
  it('registers exactly the six read tools with read scope and no ping', () => {
    const names = registeredTools.map((tool) => tool.name);
    expect(names).toHaveLength(6);
    expect(names).toEqual(
      expect.arrayContaining([
        'get_analytics',
        'get_overview',
        'list_budgets_progress',
        'list_categories',
        'list_transactions',
        'list_wallets'
      ])
    );
    for (const name of names) {
      expect(getRegisteredTool(name)?.requiredScope, name).toBe('read');
    }
    expect(getRegisteredTool('ping')).toBeUndefined();
    expect(names).not.toContain('ping');
  });

  it('denies read_write-only tools to read tokens (no such tool exists yet)', () => {
    // All v1 tools are read tools, so the read scope is allowed everywhere;
    // this pins the future write-tool rule until Tasks 5/6 register one.
    expect(isScopeAllowed('read', 'read')).toBe(true);
    expect(isScopeAllowed('read_write', 'read')).toBe(true);
    expect(isScopeAllowed('read', 'read_write')).toBe(false);
    expect(isScopeAllowed('read_write', 'read_write')).toBe(true);
  });
});

describe.skipIf(!testDatabaseUrl)('mcp read tools (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;
  let ctx: McpToolContext;

  // Parses a successful tool result back into the service-shaped payload.
  const call = async (
    handler: (
      context: McpToolContext,
      input: unknown
    ) => Promise<{
      content: { type: 'text'; text: string }[];
      isError?: boolean;
    }>,
    input: unknown
  ): Promise<unknown> => {
    const result = await handler(ctx, input);
    expect(result.isError).not.toBe(true);
    expect(result.content).toHaveLength(1);
    expect(result.content[0]?.type).toBe('text');
    return JSON.parse(result.content[0]?.text ?? 'null');
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
    ctx = {
      db,
      auth: { userId: userA, tokenId: `token-${userSuffix}`, scope: 'read' }
    };

    await db.insert(schema.authUser).values([
      { id: userA, name: 'MCP Read A', email: `${userA}@example.invalid` },
      { id: userB, name: 'MCP Read B', email: `${userB}@example.invalid` }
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
      // Same id as A's wallet: only userId separates them.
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
        id: catFood,
        userId: userB,
        name: 'B Food',
        type: 'expense',
        icon: 'fast-food',
        color: '#0000ff'
      }
    ]);

    await db.insert(schema.transactions).values([
      {
        id: txGroceries,
        userId: userA,
        walletId: walletMain,
        categoryId: catFood,
        amount: 30000,
        type: 'expense',
        notes: 'Weekly groceries run',
        transactionDate: new Date('2026-02-03T10:00:00.000Z')
      },
      {
        id: txSalary,
        userId: userA,
        walletId: walletMain,
        categoryId: catSalary,
        amount: 2100000,
        type: 'income',
        notes: 'February salary',
        transactionDate: new Date('2026-02-05T04:00:00.000Z')
      },
      {
        id: txTransfer,
        userId: userA,
        walletId: walletMain,
        targetWalletId: walletBank,
        amount: 40000,
        type: 'transfer',
        notes: 'Move to bank',
        transactionDate: new Date('2026-02-06T04:00:00.000Z')
      },
      {
        id: txGroceriesSecond,
        userId: userA,
        walletId: walletMain,
        categoryId: catFood,
        amount: 15000,
        type: 'expense',
        notes: 'Weekly groceries run 2',
        transactionDate: new Date('2026-02-04T06:00:00.000Z')
      },
      {
        id: txGroceriesOutside,
        userId: userA,
        walletId: walletMain,
        categoryId: catFood,
        amount: 9000,
        type: 'expense',
        notes: 'Weekly groceries run outside',
        transactionDate: new Date('2026-03-03T10:00:00.000Z')
      },
      {
        id: txLunch,
        userId: userA,
        walletId: walletBank,
        categoryId: catFood,
        amount: 2000,
        type: 'expense',
        notes: 'Card lunch',
        transactionDate: new Date('2026-02-04T05:00:00.000Z')
      },
      // Shared transaction id with A; distinct note and amount.
      {
        id: txForeignShared,
        userId: userB,
        walletId: walletMain,
        categoryId: catFood,
        amount: 555000,
        type: 'expense',
        notes: 'B-only groceries',
        transactionDate: new Date('2026-02-03T10:00:00.000Z')
      },
      {
        id: txForeignExtra,
        userId: userB,
        walletId: walletMain,
        categoryId: catFood,
        amount: 777000,
        type: 'expense',
        notes: 'B-only snack',
        transactionDate: new Date('2026-02-07T04:00:00.000Z')
      }
    ]);

    const febStart = new Date('2026-01-31T17:00:00.000Z');
    const febEnd = new Date('2026-02-28T16:59:59.999Z');
    await db.insert(schema.budgets).values([
      {
        id: budgetShared,
        userId: userA,
        categoryId: catFood,
        amount: 10000,
        period: 'monthly',
        startDate: febStart,
        endDate: febEnd
      },
      {
        id: budgetShared,
        userId: userB,
        categoryId: catFood,
        amount: 999000,
        period: 'monthly',
        startDate: febStart,
        endDate: febEnd
      }
    ]);
  });

  afterAll(async () => {
    await pool.query('delete from "user" where id in ($1, $2)', [userA, userB]);
    await pool.end();
  });

  it('get_overview mirrors getOverview for the same user and params', async () => {
    const payload = await call(getOverviewTool, { timeZone: jakarta, at: atFeb });
    expect(payload).toEqual(await getOverview(db, { userId: userA, timeZone: jakarta, at: atFeb }));
    expectSafeOutput(payload);
  });

  it('list_transactions mirrors listTransactions with filters and pagination', async () => {
    const input = {
      timeZone: jakarta,
      month: '2026-02',
      type: 'expense',
      search: 'groceries',
      walletId: walletMain,
      page: 1,
      pageSize: 2
    };
    const payload = await call(listTransactionsTool, input);
    expect(payload).toEqual(
      await listTransactions(db, {
        userId: userA,
        timeZone: jakarta,
        month: '2026-02',
        type: 'expense',
        search: 'groceries',
        walletId: walletMain,
        page: 1,
        pageSize: 2
      })
    );
    expectSafeOutput(payload);
  });

  it('list_transactions forwards month and pagination (page 1 vs 2, outside month excluded)', async () => {
    const filters = {
      timeZone: jakarta,
      month: '2026-02',
      type: 'expense',
      search: 'groceries',
      walletId: walletMain
    };
    const first = (await call(listTransactionsTool, {
      ...filters,
      page: 1,
      pageSize: 1
    })) as TransactionsPage;
    const second = (await call(listTransactionsTool, {
      ...filters,
      page: 2,
      pageSize: 1
    })) as TransactionsPage;

    expect(first).toEqual(
      await listTransactions(db, { userId: userA, ...filters, page: 1, pageSize: 1 })
    );
    expect(second).toEqual(
      await listTransactions(db, { userId: userA, ...filters, page: 2, pageSize: 1 })
    );

    // Different pages return different rows, and the month filter excludes
    // the March row that the same search matches.
    expect(first.rows).toHaveLength(1);
    expect(second.rows).toHaveLength(1);
    expect(first.rows[0]?.id).toBe(txGroceriesSecond);
    expect(second.rows[0]?.id).toBe(txGroceries);
    expect(first.total).toBe(2);

    const withoutMonth = (await call(listTransactionsTool, {
      ...filters,
      month: undefined,
      page: 1,
      pageSize: 10
    })) as TransactionsPage;
    expect(withoutMonth.total).toBe(3);
  });

  it('pins list_transactions and get_overview defaults (Asia/Jakarta, page 1, pageSize 20)', async () => {
    const page = await call(listTransactionsTool, {});
    expect(page).toEqual(
      await listTransactions(db, { userId: userA, timeZone: jakarta, page: 1, pageSize: 20 })
    );

    const overview = await call(getOverviewTool, {});
    expect(overview).toEqual(await getOverview(db, { userId: userA, timeZone: jakarta }));
  });

  it('list_transactions mirrors page>1 with date range and category filters', async () => {
    const input = {
      timeZone: jakarta,
      page: 1,
      pageSize: 1,
      dateFromISO: '2026-02-04T00:00:00.000Z',
      dateToISO: '2026-02-28T23:59:59.999Z',
      categoryId: catFood
    };
    const first = (await call(listTransactionsTool, input)) as TransactionsPage;
    const second = (await call(listTransactionsTool, { ...input, page: 2 })) as TransactionsPage;

    expect(first).toEqual(await listTransactions(db, { userId: userA, ...input }));
    expect(second).toEqual(await listTransactions(db, { userId: userA, ...input, page: 2 }));

    // Only the two catFood expenses inside the date window qualify; page 2
    // returns the older one.
    expect(first.rows[0]?.id).toBe(txGroceriesSecond);
    expect(second.rows[0]?.id).toBe(txLunch);
  });

  it('get_analytics mirrors getAnalytics for the same user and params', async () => {
    const payload = await call(getAnalyticsTool, { timeZone: jakarta, at: atFeb });
    expect(payload).toEqual(
      await getAnalytics(db, { userId: userA, timeZone: jakarta, at: atFeb })
    );
    expectSafeOutput(payload);
  });

  it('list_budgets_progress mirrors listBudgetsProgress for the same user and params', async () => {
    const payload = await call(listBudgetsProgressTool, { timeZone: jakarta, nowISO: atFeb });
    expect(payload).toEqual(
      await listBudgetsProgress(db, { userId: userA, timeZone: jakarta, nowISO: atFeb })
    );
    expectSafeOutput(payload);
  });

  it('list_budgets_progress never exposes user B budget amounts', async () => {
    const payload = await call(listBudgetsProgressTool, { timeZone: jakarta, nowISO: atFeb });
    expectSafeOutput(payload);
    const text = JSON.stringify(payload);
    expect(text).not.toContain(BUDGET_FOREIGN_MARKER);
    expect(text).toContain('"amountIdr":10000');
  });

  it('list_wallets mirrors the getOverview wallet list', async () => {
    const payload = await call(listWalletsTool, { timeZone: jakarta });
    expect(payload).toEqual((await getOverview(db, { userId: userA, timeZone: jakarta })).wallets);
    expectSafeOutput(payload);
  });

  it('list_categories mirrors listCategories', async () => {
    const payload = await call(listCategoriesTool, {});
    expect(payload).toEqual(await listCategories(db, { userId: userA }));
    expectSafeOutput(payload);
  });

  it('maps an invalid timeZone to a short tool error naming the field, no stack', async () => {
    const handlers = [
      getOverviewTool,
      listTransactionsTool,
      getAnalyticsTool,
      listBudgetsProgressTool,
      listWalletsTool
    ];
    for (const handler of handlers) {
      const result = await handler(ctx, { timeZone: 'Invalid/Zone' });
      expect(result.isError).toBe(true);
      const text = result.content[0]?.text ?? '';
      expect(text.toLowerCase()).toContain('timezone');
      // No echoed parameter value and no stack trace lines.
      expect(text).not.toContain('Invalid/Zone');
      expect(text).not.toContain('.ts:');
      expect(text.split('\n')).toHaveLength(1);
    }
  });

  it('maps invalid pagination input to a field-naming tool error', async () => {
    const result = await listTransactionsTool(ctx, { page: 0 });
    expect(result.isError).toBe(true);
    const text = result.content[0]?.text ?? '';
    expect(text).toContain('page');
    expect(text).not.toContain('0');
    expect(text.split('\n')).toHaveLength(1);
  });

  it('rejects pageSize above the 100 cap', async () => {
    const result = await listTransactionsTool(ctx, { pageSize: 101 });
    expect(result.isError).toBe(true);
    const text = result.content[0]?.text ?? '';
    expect(text).toContain('pageSize');
    expect(text).not.toContain('101');
    expect(text.split('\n')).toHaveLength(1);
  });
});
