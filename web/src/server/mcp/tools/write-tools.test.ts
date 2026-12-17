import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Db } from '../../db/client.server';
import * as schema from '../../db/schema';
import { getSyncPull } from '../../sync/pull.server';
import { recalculateUserWalletBalances } from '../../sync/recalculate.server';
import {
  getRegisteredTool,
  isScopeAllowed,
  registeredTools,
  type McpToolContext
} from '../register-tools.server';
import {
  confirmDraft,
  confirmTransactionTool,
  mcpConfirmTransactionSchema,
  mcpProposeTransactionSchema,
  proposeTransactionTool
} from './write-tools';

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;
const userA = `mcp-write-a-${userSuffix}`;
const userB = `mcp-write-b-${userSuffix}`;
const tokenA = `mcp-write-token-a-${userSuffix}`;
const tokenA2 = `mcp-write-token-a2-${userSuffix}`;
const tokenB = `mcp-write-token-b-${userSuffix}`;
const walletA = `mcp-write-wallet-a-${userSuffix}`;
const walletA2 = `mcp-write-wallet-a2-${userSuffix}`;
const walletB = `mcp-write-wallet-b-${userSuffix}`;
const walletConfirm = `mcp-write-wallet-confirm-${userSuffix}`;
const walletDouble = `mcp-write-wallet-double-${userSuffix}`;
const walletExpired = `mcp-write-wallet-expired-${userSuffix}`;
const walletForeign = `mcp-write-wallet-foreign-${userSuffix}`;
const walletRecovery = `mcp-write-wallet-recovery-${userSuffix}`;
const catAExpense = `mcp-write-cat-a-exp-${userSuffix}`;
const catAIncome = `mcp-write-cat-a-inc-${userSuffix}`;
const catBExpense = `mcp-write-cat-b-exp-${userSuffix}`;

// Any unique text works: the token core's hashing is covered by token.test.ts,
// and this suite only needs the FK target for drafts.
const fakeTokenHash = (label: string): string =>
  `${label}-${userSuffix}`.padEnd(64, '0').slice(0, 64);

// Fails every `update(wallets)` statement while proxying the real database:
// applySyncPush's post-insert balance recalculation always throws, so the
// transaction insert stays committed and the recovery branch is exercised.
const failWalletUpdates = (target: NodePgDatabase<typeof schema>): NodePgDatabase<typeof schema> =>
  new Proxy(target, {
    get(obj, prop, receiver) {
      if (prop === 'update') {
        const update = (table: unknown) => {
          if (table === schema.wallets) {
            throw new Error('simulated wallet balance update failure');
          }
          return obj.update(table as Parameters<typeof obj.update>[0]);
        };
        return update as typeof obj.update;
      }
      const value = Reflect.get(obj, prop, receiver);
      return typeof value === 'function' ? value.bind(obj) : value;
    }
  });

describe('mcp propose transaction registry', () => {
  it('registers propose_transaction with read_write scope', () => {
    const tool = getRegisteredTool('propose_transaction');
    expect(tool).toBeDefined();
    expect(tool?.requiredScope).toBe('read_write');
    expect(tool?.inputSchema).toBe(mcpProposeTransactionSchema);
    expect(registeredTools.filter((entry) => entry.name === 'propose_transaction')).toHaveLength(1);
  });

  it('denies the write scope to read tokens', () => {
    // The SDK dispatch closure is internal to the route module, so the scope
    // decision is asserted at the helper it calls; the end-to-end denial
    // through the exported handleMcpRequest lives in route.test.ts.
    expect(isScopeAllowed('read', 'read_write')).toBe(false);
    expect(isScopeAllowed('read_write', 'read_write')).toBe(true);
  });

  it('registers confirm_transaction with read_write scope', () => {
    const tool = getRegisteredTool('confirm_transaction');
    expect(tool).toBeDefined();
    expect(tool?.requiredScope).toBe('read_write');
    expect(tool?.inputSchema).toBe(mcpConfirmTransactionSchema);
    expect(registeredTools.filter((entry) => entry.name === 'confirm_transaction')).toHaveLength(1);
  });
});

describe.skipIf(!testDatabaseUrl)('mcp propose transaction tool (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;
  let ctx: McpToolContext;
  let ctxA2: McpToolContext;
  let ctxB: McpToolContext;

  const draftRows = async () => db.select().from(schema.mcpDrafts);
  const draftCount = async (): Promise<number> => (await draftRows()).length;

  const callOk = async (input: unknown) => {
    const result = await proposeTransactionTool(ctx, input);
    expect(result.isError).not.toBe(true);
    expect(result.content).toHaveLength(1);
    expect(result.content[0]?.type).toBe('text');
    return JSON.parse(result.content[0]?.text ?? 'null') as {
      draftId: string;
      transactionId: string;
      summary: string;
      expiresAt: string;
    };
  };

  // Every error path must stay one short line, name the field, echo nothing
  // financial, and leave no draft behind.
  const callError = async (input: unknown): Promise<string> => {
    const before = await draftCount();
    const result = await proposeTransactionTool(ctx, input);
    expect(result.isError).toBe(true);
    expect(result.content).toHaveLength(1);
    expect(result.content[0]?.type).toBe('text');
    expect(await draftCount()).toBe(before);
    const text = result.content[0]?.text ?? '';
    expect(text.split('\n')).toHaveLength(1);
    expect(text).not.toContain('.ts:');
    return text;
  };

  const transactionRows = async (id: string) =>
    db.select().from(schema.transactions).where(eq(schema.transactions.id, id));

  const walletBalance = async (id: string): Promise<number | undefined> => {
    const [row] = await db.select().from(schema.wallets).where(eq(schema.wallets.id, id));
    return row?.balance;
  };

  const draftRow = async (id: string) => {
    const [row] = await db.select().from(schema.mcpDrafts).where(eq(schema.mcpDrafts.id, id));
    return row;
  };

  // Direct draft seed for the paths propose_transaction can never produce:
  // expired rows and payloads naming a wallet that does not exist.
  const seedDraft = async (
    payloadOverrides: Record<string, unknown> = {},
    rowOverrides: Partial<typeof schema.mcpDrafts.$inferInsert> = {}
  ): Promise<{ draftId: string; transactionId: string }> => {
    const draftId = crypto.randomUUID();
    const transactionId = crypto.randomUUID();
    const now = new Date();
    await db.insert(schema.mcpDrafts).values({
      id: draftId,
      userId: userA,
      tokenId: tokenA,
      payload: {
        type: 'expense',
        amountIdr: 1000,
        walletId: walletForeign,
        categoryId: catAExpense,
        transactionId,
        transactionDate: now.toISOString(),
        ...payloadOverrides
      },
      createdAt: now,
      expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
      consumedAt: null,
      ...rowOverrides
    });
    return { draftId, transactionId };
  };

  const confirmOk = async (draftId: string) => {
    const result = await confirmTransactionTool(ctx, { draftId });
    expect(result.isError).not.toBe(true);
    expect(result.content).toHaveLength(1);
    return JSON.parse(result.content[0]?.text ?? 'null') as {
      transactionId: string;
      recovered: boolean;
      summary: string;
    };
  };

  const confirmError = async (draftId: string, context: McpToolContext = ctx): Promise<string> => {
    const result = await confirmTransactionTool(context, { draftId });
    expect(result.isError).toBe(true);
    expect(result.content).toHaveLength(1);
    expect(result.content[0]?.type).toBe('text');
    const text = result.content[0]?.text ?? '';
    expect(text.split('\n')).toHaveLength(1);
    expect(text).not.toContain('.ts:');
    return text;
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
    ctx = {
      db,
      auth: { userId: userA, tokenId: tokenA, scope: 'read_write' }
    };
    ctxA2 = {
      db,
      auth: { userId: userA, tokenId: tokenA2, scope: 'read_write' }
    };
    ctxB = {
      db,
      auth: { userId: userB, tokenId: tokenB, scope: 'read_write' }
    };

    await db.insert(schema.authUser).values([
      { id: userA, name: 'MCP Write A', email: `${userA}@example.invalid` },
      { id: userB, name: 'MCP Write B', email: `${userB}@example.invalid` }
    ]);

    await db.insert(schema.mcpTokens).values([
      {
        id: tokenA,
        userId: userA,
        name: 'Write token A',
        tokenHash: fakeTokenHash('token-a'),
        tokenLast4: 'aaaa',
        scope: 'read_write'
      },
      {
        id: tokenB,
        userId: userB,
        name: 'Write token B',
        tokenHash: fakeTokenHash('token-b'),
        tokenLast4: 'bbbb',
        scope: 'read_write'
      },
      {
        id: tokenA2,
        userId: userA,
        name: 'Write token A2',
        tokenHash: fakeTokenHash('token-a2'),
        tokenLast4: 'a2a2',
        scope: 'read_write'
      }
    ]);

    await db.insert(schema.wallets).values([
      {
        id: walletA,
        userId: userA,
        name: 'A Cash',
        type: 'cash',
        icon: 'cash-outline',
        balance: 100000,
        initialBalance: 100000
      },
      {
        id: walletA2,
        userId: userA,
        name: 'A Bank',
        type: 'bank',
        icon: 'card-outline',
        balance: 50000,
        initialBalance: 50000
      },
      {
        id: walletB,
        userId: userB,
        name: 'B Cash',
        type: 'cash',
        icon: 'cash-outline',
        balance: 900000,
        initialBalance: 900000
      },
      {
        id: walletConfirm,
        userId: userA,
        name: 'Confirm Cash',
        type: 'cash',
        icon: 'cash-outline',
        balance: 100000,
        initialBalance: 100000
      },
      {
        id: walletDouble,
        userId: userA,
        name: 'Double Cash',
        type: 'cash',
        icon: 'cash-outline',
        balance: 50000,
        initialBalance: 50000
      },
      {
        id: walletExpired,
        userId: userA,
        name: 'Expired Cash',
        type: 'cash',
        icon: 'cash-outline',
        balance: 30000,
        initialBalance: 30000
      },
      {
        id: walletForeign,
        userId: userA,
        name: 'Foreign Cash',
        type: 'cash',
        icon: 'cash-outline',
        balance: 40000,
        initialBalance: 40000
      },
      {
        id: walletRecovery,
        userId: userA,
        name: 'Recovery Cash',
        type: 'cash',
        icon: 'cash-outline',
        balance: 100000,
        initialBalance: 100000
      }
    ]);

    await db.insert(schema.categories).values([
      {
        id: catAExpense,
        userId: userA,
        name: 'A Food',
        type: 'expense',
        icon: 'fast-food',
        color: '#f43f5e'
      },
      {
        id: catAIncome,
        userId: userA,
        name: 'A Salary',
        type: 'income',
        icon: 'briefcase',
        color: '#10b981'
      },
      {
        id: catBExpense,
        userId: userB,
        name: 'B Food',
        type: 'expense',
        icon: 'fast-food',
        color: '#0000ff'
      }
    ]);
  });

  afterAll(async () => {
    await pool.query('delete from "user" where id in ($1, $2)', [userA, userB]);
    await pool.end();
  });

  it('rejects every mirrored domain-rule violation without creating a draft', async () => {
    const cases: {
      name: string;
      input: Record<string, unknown>;
      field: string;
      notContains?: string;
    }[] = [
      {
        name: 'transfer without a target wallet',
        input: { type: 'transfer', amountIdr: 1000, walletId: walletA },
        field: 'targetWalletId'
      },
      {
        name: 'transfer to the source wallet',
        input: { type: 'transfer', amountIdr: 1000, walletId: walletA, targetWalletId: walletA },
        field: 'targetWalletId'
      },
      {
        name: 'transfer with a category',
        input: {
          type: 'transfer',
          amountIdr: 1000,
          walletId: walletA,
          targetWalletId: walletA2,
          categoryId: catAExpense
        },
        field: 'categoryId'
      },
      {
        name: 'expense without a category',
        input: { type: 'expense', amountIdr: 1000, walletId: walletA },
        field: 'categoryId'
      },
      {
        name: 'income with an expense category',
        input: { type: 'income', amountIdr: 1000, walletId: walletA, categoryId: catAExpense },
        field: 'categoryId'
      },
      {
        name: 'zero amount',
        input: { type: 'expense', amountIdr: 0, walletId: walletA, categoryId: catAExpense },
        field: 'amountIdr'
      },
      {
        name: 'negative amount',
        input: { type: 'expense', amountIdr: -500, walletId: walletA, categoryId: catAExpense },
        field: 'amountIdr',
        notContains: '-500'
      },
      {
        name: 'fractional amount',
        input: { type: 'expense', amountIdr: 10.5, walletId: walletA, categoryId: catAExpense },
        field: 'amountIdr',
        notContains: '10.5'
      },
      {
        name: 'date-only transaction date',
        input: {
          type: 'expense',
          amountIdr: 1000,
          walletId: walletA,
          categoryId: catAExpense,
          transactionDateISO: '2026-02-15'
        },
        field: 'transactionDateISO',
        notContains: '2026-02-15'
      },
      {
        name: 'notes over the 500 character cap',
        input: {
          type: 'expense',
          amountIdr: 1000,
          walletId: walletA,
          categoryId: catAExpense,
          notes: 'n'.repeat(501)
        },
        field: 'notes',
        notContains: 'n'.repeat(20)
      }
    ];

    for (const testCase of cases) {
      const text = await callError(testCase.input);
      expect(text, testCase.name).toContain(testCase.field);
      if (testCase.notContains) {
        expect(text, testCase.name).not.toContain(testCase.notContains);
      }
    }

    // The date error must tell the model how to fix it, not just reject.
    const dateOnly = await callError({
      type: 'expense',
      amountIdr: 1000,
      walletId: walletA,
      categoryId: catAExpense,
      transactionDateISO: '2026-02-15'
    });
    expect(dateOnly).toContain('full ISO timestamp with offset');
  });

  it('accepts a full offset timestamp and stores the UTC instant', async () => {
    const created = await callOk({
      type: 'expense',
      amountIdr: 12000,
      walletId: walletA,
      categoryId: catAExpense,
      transactionDateISO: '2026-02-15T12:00:00+07:00'
    });

    const [row] = await db
      .select()
      .from(schema.mcpDrafts)
      .where(eq(schema.mcpDrafts.id, created.draftId));
    expect(row).toBeDefined();
    const payload = row.payload as Record<string, unknown>;
    expect(payload.transactionDate).toBe('2026-02-15T05:00:00.000Z');
    expect(payload.transactionId).toBe(created.transactionId);
  });

  it('persists a draft with a 10-minute TTL, a pre-generated id and validated fields only', async () => {
    const before = await draftCount();
    const created = await callOk({
      type: 'expense',
      amountIdr: 25000,
      walletId: walletA,
      categoryId: catAExpense,
      notes: 'Coffee',
      transactionDateISO: '2026-02-15T12:00:00+07:00'
    });
    expect(await draftCount()).toBe(before + 1);

    const [row] = await db
      .select()
      .from(schema.mcpDrafts)
      .where(eq(schema.mcpDrafts.id, created.draftId));
    expect(row).toBeDefined();
    expect(row.userId).toBe(userA);
    expect(row.tokenId).toBe(tokenA);
    expect(row.consumedAt).toBeNull();
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBe(10 * 60 * 1000);
    expect(new Date(created.expiresAt).getTime()).toBe(row.expiresAt.getTime());

    const payload = row.payload as Record<string, unknown>;
    // Exact equality pins "validated fields only": no userId, tokenId or
    // other server-side column may leak into the stored payload.
    expect(payload).not.toHaveProperty('userId');
    expect(payload).not.toHaveProperty('tokenId');
    expect(payload).toEqual({
      type: 'expense',
      amountIdr: 25000,
      walletId: walletA,
      categoryId: catAExpense,
      notes: 'Coffee',
      transactionId: created.transactionId,
      transactionDate: '2026-02-15T05:00:00.000Z'
    });
    expect(created.summary).toContain('25000 IDR');
    expect(created.summary).toContain('confirm_transaction');
  });

  it('trims notes and stores a whitespace-only note as absent (mobile parity)', async () => {
    const padded = await callOk({
      type: 'expense',
      amountIdr: 1000,
      walletId: walletA,
      categoryId: catAExpense,
      notes: '  Coffee at the corner  '
    });
    const [paddedRow] = await db
      .select()
      .from(schema.mcpDrafts)
      .where(eq(schema.mcpDrafts.id, padded.draftId));
    expect((paddedRow.payload as Record<string, unknown>).notes).toBe('Coffee at the corner');

    const blank = await callOk({
      type: 'expense',
      amountIdr: 1000,
      walletId: walletA,
      categoryId: catAExpense,
      notes: '   \n\t  '
    });
    const [blankRow] = await db
      .select()
      .from(schema.mcpDrafts)
      .where(eq(schema.mcpDrafts.id, blank.draftId));
    expect(blankRow.payload).not.toHaveProperty('notes');
  });

  it('creates two distinct drafts for two proposes', async () => {
    const first = await callOk({
      type: 'income',
      amountIdr: 50000,
      walletId: walletA,
      categoryId: catAIncome
    });
    const second = await callOk({
      type: 'income',
      amountIdr: 50000,
      walletId: walletA,
      categoryId: catAIncome
    });

    expect(second.draftId).not.toBe(first.draftId);
    expect(second.transactionId).not.toBe(first.transactionId);
    const rows = await draftRows();
    expect(rows.filter((row) => row.id === first.draftId)).toHaveLength(1);
    expect(rows.filter((row) => row.id === second.draftId)).toHaveLength(1);
  });

  it('stores transfer drafts with a target wallet and no category', async () => {
    const created = await callOk({
      type: 'transfer',
      amountIdr: 7000,
      walletId: walletA,
      targetWalletId: walletA2
    });
    const [row] = await db
      .select()
      .from(schema.mcpDrafts)
      .where(eq(schema.mcpDrafts.id, created.draftId));
    const payload = row.payload as Record<string, unknown>;
    expect(payload.targetWalletId).toBe(walletA2);
    expect(payload).not.toHaveProperty('categoryId');
  });

  it('drops targetWalletId for non-transfer drafts (mobile sends null)', async () => {
    const created = await callOk({
      type: 'expense',
      amountIdr: 3000,
      walletId: walletA,
      categoryId: catAExpense,
      targetWalletId: walletA2
    });
    const [row] = await db
      .select()
      .from(schema.mcpDrafts)
      .where(eq(schema.mcpDrafts.id, created.draftId));
    expect(row.payload).not.toHaveProperty('targetWalletId');
  });

  it('maps foreign and nonexistent wallet/category ids to one generic error', async () => {
    const inputs = [
      { type: 'expense', amountIdr: 1000, walletId: walletB, categoryId: catAExpense },
      {
        type: 'expense',
        amountIdr: 1000,
        walletId: `missing-wallet-${userSuffix}`,
        categoryId: catAExpense
      },
      { type: 'expense', amountIdr: 1000, walletId: walletA, categoryId: catBExpense },
      {
        type: 'expense',
        amountIdr: 1000,
        walletId: walletA,
        categoryId: `missing-cat-${userSuffix}`
      },
      { type: 'transfer', amountIdr: 1000, walletId: walletA, targetWalletId: walletB }
    ];

    const messages: string[] = [];
    for (const input of inputs) {
      messages.push(await callError(input));
    }
    for (const text of messages) {
      expect(text).toBe(messages[0]);
    }
    expect(messages[0]).toContain('not found');
    // No existence oracle: the message never hints that the row exists for
    // someone else.
    expect(messages[0]?.toLowerCase()).not.toContain('other user');
    expect(messages[0]?.toLowerCase()).not.toContain('forbidden');
  });

  // -------------------------------------------------------------------------
  // confirm_transaction (Task 6)
  // -------------------------------------------------------------------------

  it('confirm posts exactly one revisioned transaction, updates the balance, and is pull-visible', async () => {
    const proposed = await callOk({
      type: 'expense',
      amountIdr: 25000,
      walletId: walletConfirm,
      categoryId: catAExpense,
      notes: 'Confirm me'
    });

    const confirmed = await confirmOk(proposed.draftId);
    expect(confirmed.transactionId).toBe(proposed.transactionId);
    expect(confirmed.recovered).toBe(false);
    expect(confirmed.summary).toContain(proposed.transactionId);

    const rows = await transactionRows(proposed.transactionId);
    expect(rows).toHaveLength(1);
    expect(rows[0].serverRevision).toBeGreaterThan(0);
    expect(rows[0]).toMatchObject({
      walletId: walletConfirm,
      categoryId: catAExpense,
      amount: 25000,
      type: 'expense',
      notes: 'Confirm me'
    });
    // Hand-computed: 100000 initial - 25000 expense.
    expect(await walletBalance(walletConfirm)).toBe(75000);

    // The same row is what a mobile pull sees, so confirm needs no extra
    // delivery step beyond the sync push.
    const page = await getSyncPull(db, { userId: userA, sinceRevision: 0, limit: 100 });
    expect(page.changes.transactions.map((tx) => tx.id)).toContain(proposed.transactionId);
  });

  it('double confirm returns one generic error and never duplicates the transaction', async () => {
    const proposed = await callOk({
      type: 'income',
      amountIdr: 20000,
      walletId: walletDouble,
      categoryId: catAIncome
    });

    const first = await confirmOk(proposed.draftId);
    expect(first.recovered).toBe(false);
    // Hand-computed: 50000 initial + 20000 income.
    expect(await walletBalance(walletDouble)).toBe(70000);

    const text = await confirmError(proposed.draftId);
    expect(text).toContain('Draft not available');
    // The error names no draft payload content or ids beyond the generic text.
    expect(text).not.toContain('20000');
    expect(text).not.toContain(walletDouble);
    expect(await transactionRows(proposed.transactionId)).toHaveLength(1);
    expect(await walletBalance(walletDouble)).toBe(70000);
  });

  it('rejects an expired draft without posting anything', async () => {
    const { draftId, transactionId } = await seedDraft(
      { walletId: walletExpired },
      { expiresAt: new Date(Date.now() - 60_000) }
    );

    const text = await confirmError(draftId);
    expect(text).toContain('Draft not available');
    expect(await transactionRows(transactionId)).toHaveLength(0);
    // The claim predicate never matched, so the row is untouched.
    expect((await draftRow(draftId)).consumedAt).toBeNull();
  });

  it('rejects a draft confirmed by another user or another token and leaves it untouched', async () => {
    const { draftId, transactionId } = await seedDraft({ walletId: walletForeign });

    const text = await confirmError(draftId, ctxB);
    expect(text).toContain('Draft not available');
    expect(await transactionRows(transactionId)).toHaveLength(0);
    expect((await draftRow(draftId)).consumedAt).toBeNull();

    // Same user, different token: isolates the claim's tokenId predicate
    // (the ctxB case above changes userId and tokenId together).
    const sameUserText = await confirmError(draftId, ctxA2);
    expect(sameUserText).toBe(text);
    expect(await transactionRows(transactionId)).toHaveLength(0);
    expect((await draftRow(draftId)).consumedAt).toBeNull();
  });

  it('recovers a post-insert failure on retry with the same transaction id', async () => {
    const proposed = await callOk({
      type: 'expense',
      amountIdr: 25000,
      walletId: walletRecovery,
      categoryId: catAExpense
    });

    const failingDb = failWalletUpdates(db);
    let recoveryAttempts = 0;
    // First recovery attempt fails (so the first confirm throws and releases
    // the claim); the second really recalculates on the unwrapped database.
    const flakyRecalculate = async (_db: Db, userId: string): Promise<void> => {
      recoveryAttempts += 1;
      if (recoveryAttempts === 1) {
        throw new Error('simulated recovery failure');
      }
      await recalculateUserWalletBalances(db, userId);
    };
    const params = { userId: userA, tokenId: tokenA, draftId: proposed.draftId };

    await expect(
      confirmDraft(failingDb, params, { recalculate: flakyRecalculate })
    ).rejects.toThrow(
      'Transaction saved but balance recalculation failed; the draft was released. Retry confirm_transaction with the same draftId.'
    );

    const recovered = await confirmDraft(failingDb, params, { recalculate: flakyRecalculate });
    expect(recovered).toEqual({ transactionId: proposed.transactionId, recovered: true });
    expect(await transactionRows(proposed.transactionId)).toHaveLength(1);
    // Hand-computed: 100000 initial - 25000 expense.
    expect(await walletBalance(walletRecovery)).toBe(75000);
  });

  it('releases the claim when the push fails before the insert, leaving no rows', async () => {
    const { draftId, transactionId } = await seedDraft({
      walletId: `mcp-write-missing-wallet-${userSuffix}`
    });

    const first = await confirmError(draftId);
    expect(first).toContain('Retry confirm_transaction');
    expect((await draftRow(draftId)).consumedAt).toBeNull();
    expect(await transactionRows(transactionId)).toHaveLength(0);

    // The draft payload is immutable, so a retry fails identically; the point
    // is that it stays retryable and never leaves a partial row behind.
    const second = await confirmError(draftId);
    expect(second).toBe(first);
    expect((await draftRow(draftId)).consumedAt).toBeNull();
    expect(await transactionRows(transactionId)).toHaveLength(0);
  });
});
