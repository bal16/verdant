import { and, eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import { applySyncPush } from './apply-push.server';
import { getSyncPull } from './pull.server';
import { allocateRevisionBlock, finishRevisionBlock } from './revisions.server';
import { syncPayloadSchema, type SyncPayload } from './sync-contract';

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;

const makePayload = (partial: Record<string, unknown> = {}): SyncPayload =>
  syncPayloadSchema.parse({
    tombstones: [],
    categories: [],
    wallets: [],
    budgets: [],
    transactions: [],
    ...partial
  });

// WHY users are fresh per test: pull semantics are per-user counter /
// block state, and allocated revisions must never leak across cases.
const freshUser = (label: string) => `pull-test-${label}-${userSuffix}`;

// Changes are grouped per contract array; tests map every id back to
// its seeded revision to assert global ordering.
const pageIdsInRevisionOrder = (changes: SyncPayload): string[] => [
  ...changes.categories.map((row) => row.id),
  ...changes.wallets.map((row) => row.id),
  ...changes.transactions.map((row) => row.id),
  ...changes.budgets.map((row) => row.id),
  ...changes.tombstones.map((row) => row.id)
];

describe.skipIf(!testDatabaseUrl)('getSyncPull (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  const seedUser = async (userId: string) => {
    await db.insert(schema.authUser).values({
      id: userId,
      name: `Pull Test ${userId}`,
      email: `${userId}@example.invalid`
    });
  };

  const setCounter = async (userId: string, revision: number) => {
    await db.insert(schema.syncCounters).values({ userId, revision }).onConflictDoUpdate({
      target: schema.syncCounters.userId,
      set: { revision }
    });
  };

  const seedCategory = async (userId: string, id: string, serverRevision: number) => {
    await db.insert(schema.categories).values({
      id,
      userId,
      name: `Category ${id}`,
      type: 'expense',
      icon: 'fast-food-outline',
      color: '#f43f5e',
      serverRevision,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z')
    });
  };

  const seedWallet = async (
    userId: string,
    id: string,
    serverRevision: number,
    name = `Wallet ${id}`
  ) => {
    await db.insert(schema.wallets).values({
      id,
      userId,
      name,
      type: 'cash',
      icon: 'wallet-outline',
      balance: 100000,
      initialBalance: 100000,
      serverRevision,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z')
    });
  };

  const seedTransaction = async (
    userId: string,
    id: string,
    walletId: string,
    serverRevision: number
  ) => {
    await db.insert(schema.transactions).values({
      id,
      userId,
      walletId,
      categoryId: null,
      amount: 10000,
      type: 'expense',
      targetWalletId: null,
      notes: null,
      transactionDate: new Date('2026-01-02T00:00:00.000Z'),
      syncedAt: null,
      serverRevision,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z')
    });
  };

  const seedBudget = async (
    userId: string,
    id: string,
    categoryId: string,
    serverRevision: number
  ) => {
    await db.insert(schema.budgets).values({
      id,
      userId,
      categoryId,
      amount: 300000,
      period: 'monthly',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-01-31T00:00:00.000Z'),
      serverRevision
    });
  };

  const seedTombstone = async (userId: string, id: string, serverRevision: number) => {
    await db.insert(schema.tombstones).values({
      id,
      userId,
      tableName: 'transactions',
      deletedAt: new Date('2026-01-03T00:00:00.000Z'),
      serverRevision
    });
  };

  // Ids in revision order for the seeded interleaved set below.
  const seedInterleaved = async (userId: string) => {
    const ids = {
      category: `cat-${userId}`,
      wallet: `wal-${userId}`,
      transaction: `tx-${userId}`,
      budget: `bud-${userId}`,
      tombstone: `del-${userId}`
    };
    await seedCategory(userId, ids.category, 1);
    await seedWallet(userId, ids.wallet, 2);
    await seedTransaction(userId, ids.transaction, ids.wallet, 3);
    await seedBudget(userId, ids.budget, ids.category, 4);
    await seedTombstone(userId, ids.tombstone, 5);
    await setCounter(userId, 5);
    return ids;
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
  });

  afterAll(async () => {
    await pool.query('delete from "user" where id like $1', [`pull-test-%-${userSuffix}`]);
    await pool.end();
  });

  it('empty pull: coherent head/cursor, hasMore=false, empty contract arrays', async () => {
    const userId = freshUser('empty');
    await seedUser(userId);

    const result = await getSyncPull(db, { userId, sinceRevision: 0, limit: 500 });

    expect(result.headRevision).toBe(0);
    expect(result.nextCursor).toBe(0);
    expect(result.hasMore).toBe(false);
    expect(result.changes).toEqual({
      tombstones: [],
      categories: [],
      wallets: [],
      budgets: [],
      transactions: []
    });
  });

  it('ordering + cap: pages walk by nextCursor, union is every row exactly once, ascending', async () => {
    const userId = freshUser('ordering');
    await seedUser(userId);
    const ids = await seedInterleaved(userId);
    const revisionOf = new Map<string, number>([
      [ids.category, 1],
      [ids.wallet, 2],
      [ids.transaction, 3],
      [ids.budget, 4],
      [ids.tombstone, 5]
    ]);

    const walked: string[] = [];
    let cursor = 0;
    let pageCount = 0;
    for (;;) {
      const page = await getSyncPull(db, { userId, sinceRevision: cursor, limit: 2 });
      pageCount += 1;
      const pageRevisions = pageIdsInRevisionOrder(page.changes).map((id) => revisionOf.get(id));
      // Each page is internally ascending and never exceeds the cursor claim.
      expect([...pageRevisions].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(pageRevisions);
      walked.push(...pageIdsInRevisionOrder(page.changes));
      cursor = page.nextCursor;
      if (!page.hasMore) {
        break;
      }
      expect(pageCount).toBeLessThan(10);
    }

    expect(pageCount).toBe(3);
    expect(cursor).toBe(5);
    expect(new Set(walked).size).toBe(walked.length);
    expect([...walked].sort((a, b) => (revisionOf.get(a) ?? 0) - (revisionOf.get(b) ?? 0))).toEqual(
      walked
    );
    expect(new Set(walked)).toEqual(new Set(Object.values(ids)));
  });

  it('user isolation: other user rows never appear; since beyond head is empty and stable', async () => {
    const userA = freshUser('iso-a');
    const userB = freshUser('iso-b');
    await seedUser(userA);
    await seedUser(userB);

    const sharedWalletId = `shared-${userSuffix}`;
    await seedWallet(userA, sharedWalletId, 1, 'A wallet');
    await seedWallet(userB, sharedWalletId, 1, 'B wallet');
    await seedCategory(userB, `b-only-${userSuffix}`, 2);
    await setCounter(userA, 1);
    await setCounter(userB, 2);

    const pullA = await getSyncPull(db, { userId: userA, sinceRevision: 0, limit: 500 });
    expect(pullA.changes.wallets.map((row) => row.name)).toEqual(['A wallet']);
    expect(pullA.changes.categories).toEqual([]);

    const pullB = await getSyncPull(db, { userId: userB, sinceRevision: 0, limit: 500 });
    expect(pullB.changes.wallets.map((row) => row.name)).toEqual(['B wallet']);
    expect(pullB.changes.categories).toHaveLength(1);

    const beyond = await getSyncPull(db, { userId: userA, sinceRevision: 999, limit: 500 });
    expect(beyond.changes).toEqual({
      tombstones: [],
      categories: [],
      wallets: [],
      budgets: [],
      transactions: []
    });
    // Documented equivalent: the cursor is never rewound, and headRevision
    // is reported at at least the caller cursor so nextCursor <= headRevision.
    expect(beyond.nextCursor).toBe(999);
    expect(beyond.headRevision).toBeGreaterThanOrEqual(beyond.nextCursor);
    expect(beyond.hasMore).toBe(false);
  });

  it('transient hole: an open block withholds the higher committed row until the missing row lands and the block finishes', async () => {
    const userId = freshUser('transient');
    await seedUser(userId);

    // Manufacture the M1 state through the real mechanism: allocate an
    // open block for revisions [1, 2], commit only revision 2.
    const block = await allocateRevisionBlock(db, userId, 2);
    expect(block.end - block.start + 1).toBe(2);
    const lateId = `late-${userId}`;
    const earlyId = `early-${userId}`;
    await seedWallet(userId, earlyId, block.end);

    const blocked = await getSyncPull(db, { userId, sinceRevision: 0, limit: 500 });
    // The higher row must not be safely consumable yet: it is withheld
    // behind the open barrier and the cursor cannot pass the missing
    // revision at block.start.
    expect(blocked.changes.wallets.map((row) => row.id)).toEqual([]);
    expect(blocked.nextCursor).toBeLessThan(block.start);
    expect(blocked.hasMore).toBe(true);

    // The missing row commits late, then the push finishes its block.
    await seedWallet(userId, lateId, block.start);
    await finishRevisionBlock(db, userId, block.start);

    const unblocked = await getSyncPull(db, {
      userId,
      sinceRevision: blocked.nextCursor,
      limit: 500
    });
    expect(unblocked.changes.wallets.map((row) => row.id).sort()).toEqual([earlyId, lateId].sort());
    expect(unblocked.nextCursor).toBe(block.end);
    expect(unblocked.hasMore).toBe(false);
  });

  it('abandoned gap: a finished block with a permanently missing revision does not stall pull', async () => {
    const userId = freshUser('abandoned');
    await seedUser(userId);

    const block = await allocateRevisionBlock(db, userId, 3);
    const firstId = `first-${userId}`;
    const thirdId = `third-${userId}`;
    await seedWallet(userId, firstId, block.start);
    // block.start + 1 is burned/abandoned: its push finished without it.
    await seedWallet(userId, thirdId, block.end);
    await finishRevisionBlock(db, userId, block.start);

    const result = await getSyncPull(db, { userId, sinceRevision: 0, limit: 500 });
    expect(result.changes.wallets.map((row) => row.id).sort()).toEqual([firstId, thirdId].sort());
    expect(result.nextCursor).toBe(block.end);
    expect(result.hasMore).toBe(false);
  });

  it('crashed push: a stale open block stops barring pull after its heartbeat TTL', async () => {
    const userId = freshUser('stale');
    await seedUser(userId);

    const block = await allocateRevisionBlock(db, userId, 2);
    const secondId = `second-${userId}`;
    await seedWallet(userId, secondId, block.end);
    // Simulate a crashed push: no finish, heartbeat long past the TTL.
    await db
      .update(schema.syncRevisionBlocks)
      .set({ updatedAt: new Date(Date.now() - 60 * 60 * 1000) })
      .where(
        and(
          eq(schema.syncRevisionBlocks.userId, userId),
          eq(schema.syncRevisionBlocks.blockStart, block.start)
        )
      );

    const result = await getSyncPull(db, { userId, sinceRevision: 0, limit: 500 });
    expect(result.changes.wallets.map((row) => row.id)).toEqual([secondId]);
    expect(result.nextCursor).toBe(block.end);
    expect(result.hasMore).toBe(false);
  });

  it('payload shape: contract-only fields, Dates serialize as ISO, JSON re-parses through the import schema', async () => {
    const userId = freshUser('shape');
    await seedUser(userId);
    const ids = await seedInterleaved(userId);

    const result = await getSyncPull(db, { userId, sinceRevision: 0, limit: 500 });
    for (const rows of [
      result.changes.tombstones,
      result.changes.categories,
      result.changes.wallets,
      result.changes.budgets,
      result.changes.transactions
    ]) {
      for (const row of rows) {
        expect(row).not.toHaveProperty('userId');
        expect(row).not.toHaveProperty('serverRevision');
      }
    }

    const json = JSON.stringify(result);
    expect(json).toContain('2026-01-01T00:00:00.000Z');
    const reparsed = syncPayloadSchema.parse(JSON.parse(json).changes);
    expect(reparsed.categories.map((row) => row.id)).toEqual([ids.category]);
    expect(reparsed.wallets.map((row) => row.id)).toEqual([ids.wallet]);
    expect(reparsed.transactions.map((row) => row.id)).toEqual([ids.transaction]);
    expect(reparsed.budgets.map((row) => row.id)).toEqual([ids.budget]);
    expect(reparsed.tombstones).toEqual([
      {
        id: ids.tombstone,
        tableName: 'transactions',
        deletedAt: expect.any(Date)
      }
    ]);
    // Dates arrive as Date instances server-side (the mobile Zod schema
    // accepts the ISO strings the route emits; see route comment).
    expect(result.changes.wallets[0]?.createdAt).toBeInstanceOf(Date);
  });

  it('real push then pull: finished block rows are delivered and the cursor settles at the push head', async () => {
    const userId = freshUser('pushpull');
    await seedUser(userId);
    const walletId = `pp-wallet-${userSuffix}`;
    const categoryId = `pp-category-${userSuffix}`;
    const txId = `pp-tx-${userSuffix}`;

    const pushed = await applySyncPush(db, {
      userId,
      deviceId: 'dev-pull',
      changes: makePayload({
        categories: [
          {
            id: categoryId,
            name: 'Food',
            type: 'expense',
            icon: 'fast-food-outline',
            color: '#f43f5e',
            createdAt: new Date(500),
            updatedAt: new Date(1000)
          }
        ],
        wallets: [
          {
            id: walletId,
            name: 'Main',
            type: 'cash',
            icon: 'wallet-outline',
            balance: 999999,
            initialBalance: 100000,
            createdAt: new Date(500),
            updatedAt: new Date(1000)
          }
        ],
        transactions: [
          {
            id: txId,
            walletId,
            categoryId,
            amount: 25000,
            type: 'expense',
            targetWalletId: null,
            notes: 'groceries',
            transactionDate: new Date(1000),
            syncedAt: null,
            createdAt: new Date(500),
            updatedAt: new Date(1000)
          }
        ]
      })
    });
    expect(pushed.applied).toBe(3);
    expect(pushed.revision).toBeGreaterThan(0);

    const pulled = await getSyncPull(db, { userId, sinceRevision: 0, limit: 500 });
    expect(pulled.changes.categories.map((row) => row.id)).toEqual([categoryId]);
    expect(pulled.changes.wallets.map((row) => row.id)).toEqual([walletId]);
    expect(pulled.changes.transactions.map((row) => row.id)).toEqual([txId]);
    expect(pulled.nextCursor).toBe(pushed.revision);
    expect(pulled.headRevision).toBe(pushed.revision);
    expect(pulled.hasMore).toBe(false);

    const settled = await getSyncPull(db, {
      userId,
      sinceRevision: pulled.nextCursor,
      limit: 500
    });
    expect(settled.nextCursor).toBe(pushed.revision);
    expect(settled.hasMore).toBe(false);
    expect(settled.changes.transactions).toEqual([]);
  });

  it('clamps an over-large limit instead of failing the pull', async () => {
    const userId = freshUser('clamp');
    await seedUser(userId);
    await seedWallet(userId, `clamp-wallet-${userSuffix}`, 1);
    await setCounter(userId, 1);

    const result = await getSyncPull(db, { userId, sinceRevision: 0, limit: 999999 });
    expect(result.changes.wallets).toHaveLength(1);
    expect(result.nextCursor).toBe(1);
    expect(result.hasMore).toBe(false);
  });

  // C1 regression (Task 9 review): a block allocated between the
  // barrier read and the head read must not be jumped. The hook
  // pauses pull exactly in that window while a real allocation and
  // a late high-revision commit land.
  it('allocation inside the read window: empty page never advances past the new block, late row still delivered (C1)', async () => {
    const userId = freshUser('window-empty');
    await seedUser(userId);

    let injectedBlock: Awaited<ReturnType<typeof allocateRevisionBlock>> | undefined;
    const lateId = `window-late-${userId}`;
    const result = await getSyncPull(
      db,
      { userId, sinceRevision: 0, limit: 500 },
      {
        afterBarrierRead: async ({ attempt }) => {
          if (attempt !== 1 || injectedBlock) {
            return;
          }
          // Inside the window: allocate [1,3], commit only rev 3.
          injectedBlock = await allocateRevisionBlock(db, userId, 3);
          await seedWallet(userId, lateId, injectedBlock.end);
        }
      }
    );
    expect(injectedBlock).toBeDefined();
    const block = injectedBlock as NonNullable<typeof injectedBlock>;
    // No skip: cursor stays below the block (its earlier revisions
    // may still commit), and the rev-3 row is not consumable yet.
    expect(result.nextCursor).toBeLessThan(block.start);
    expect(result.changes.wallets.map((row) => row.id)).not.toContain(lateId);
    expect(result.hasMore).toBe(true);

    // The missing rows commit late; the block finishes.
    await seedWallet(userId, `window-early-${userId}`, block.start);
    await finishRevisionBlock(db, userId, block.start);

    const followUp = await getSyncPull(db, {
      userId,
      sinceRevision: result.nextCursor,
      limit: 500
    });
    expect(followUp.changes.wallets.map((row) => row.id).sort()).toEqual(
      [lateId, `window-early-${userId}`].sort()
    );
    expect(followUp.nextCursor).toBe(block.end);
    expect(followUp.hasMore).toBe(false);
  });

  it('allocation inside the read window: non-empty page does not jump a slow earlier block (C1)', async () => {
    const userId = freshUser('window-two-block');
    await seedUser(userId);
    // Committed rev 1 in a finished block (manual seed + counter).
    const firstId = `tb-first-${userId}`;
    await seedWallet(userId, firstId, 1);
    await setCounter(userId, 1);

    const slowLateId = `tb-slow-late-${userId}`;
    const fastId = `tb-fast-${userId}`;
    let slowBlock: Awaited<ReturnType<typeof allocateRevisionBlock>> | undefined;
    const result = await getSyncPull(
      db,
      { userId, sinceRevision: 0, limit: 500 },
      {
        afterBarrierRead: async ({ attempt }) => {
          if (attempt !== 1 || slowBlock) {
            return;
          }
          // Inside the window: a slow block [2,3] opens (nothing
          // committed yet), then a fast block [4,4] allocates,
          // commits rev 4 and finishes.
          slowBlock = await allocateRevisionBlock(db, userId, 2);
          const fastBlock = await allocateRevisionBlock(db, userId, 1);
          await seedWallet(userId, fastId, fastBlock.start);
          await finishRevisionBlock(db, userId, fastBlock.start);
        }
      }
    );
    expect(slowBlock).toBeDefined();
    const slow = slowBlock as NonNullable<typeof slowBlock>;
    // The cursor must not jump the slow block: rev 4 is withheld
    // behind it, only the pre-window rev 1 is consumable.
    expect(result.nextCursor).toBeLessThan(slow.start);
    expect(result.changes.wallets.map((row) => row.id)).toEqual([firstId]);
    expect(result.hasMore).toBe(true);

    // Slow block commits its low row late and finishes; pulling
    // from the returned cursor delivers everything exactly once.
    await seedWallet(userId, slowLateId, slow.start);
    await finishRevisionBlock(db, userId, slow.start);

    const followUp = await getSyncPull(db, {
      userId,
      sinceRevision: result.nextCursor,
      limit: 500
    });
    const union = [
      ...result.changes.wallets.map((row) => row.id),
      ...followUp.changes.wallets.map((row) => row.id)
    ];
    expect(new Set(union).size).toBe(union.length);
    expect(union.sort()).toEqual([firstId, slowLateId, fastId].sort());
    expect(followUp.nextCursor).toBe(4);
    expect(followUp.hasMore).toBe(false);
  });

  it('retry exhaustion: window churn on every attempt returns a conservative empty page', async () => {
    const userId = freshUser('exhaustion');
    await seedUser(userId);
    let injections = 0;
    // Five open blocks [1..5]. (An allocation ABOVE the current
    // barrier between barrier-read and head-read is harmless — the
    // snapshot and both barrier reads agree on the smallest block —
    // so churn must move the barrier itself: finish the barrier
    // block inside every window, changing B2 vs B1 each attempt.)
    for (let index = 0; index < 5; index += 1) {
      await allocateRevisionBlock(db, userId, 1);
    }

    const result = await getSyncPull(
      db,
      { userId, sinceRevision: 0, limit: 500 },
      {
        afterBarrierRead: async ({ barrierStart }) => {
          injections += 1;
          if (barrierStart !== undefined) {
            await finishRevisionBlock(db, userId, barrierStart);
          }
        }
      }
    );

    expect(injections).toBe(5);
    expect(result.changes).toEqual({
      tombstones: [],
      categories: [],
      wallets: [],
      budgets: [],
      transactions: []
    });
    expect(result.nextCursor).toBe(0);
    expect(result.hasMore).toBe(true);
    expect(result.headRevision).toBeGreaterThanOrEqual(result.nextCursor);
  });

  // R1 regression (second review): a block that allocates AND
  // finishes between the barrier read and the head read netted
  // B1==B2 and H1==H2 under the old loop, so its row (seeded after
  // the snapshot) was jumped permanently. Sampling head H0 BEFORE
  // the barrier read closes this: the counter is monotonic, so
  // H0 != H1 proves an allocation happened inside the window.
  it('allocate-and-finish inside the window is retried, rev10 delivered not skipped (R1)', async () => {
    const userId = freshUser('r1');
    await seedUser(userId);
    // Base state: counter head 9, no open blocks, cursor at 9.
    await seedWallet(userId, `r1-base-${userId}`, 9);
    await setCounter(userId, 9);

    const rev10Id = `r1-rev10-${userId}`;
    let injected: Awaited<ReturnType<typeof allocateRevisionBlock>> | undefined;
    const result = await getSyncPull(
      db,
      { userId, sinceRevision: 9, limit: 500 },
      {
        afterBarrierRead: async ({ attempt }) => {
          if (attempt !== 1 || injected) {
            return;
          }
          // Inside the window (after barrier read): allocate only.
          injected = await allocateRevisionBlock(db, userId, 3);
        },
        afterSnapshotRead: async ({ attempt }) => {
          if (attempt !== 1 || !injected) {
            return;
          }
          // After the snapshot (which saw 0 rows > 9): the block's
          // first row commits late and the block finishes — all
          // before the barrier/head re-reads.
          await seedWallet(userId, rev10Id, injected.start);
          await finishRevisionBlock(db, userId, injected.start);
        }
      }
    );

    expect(injected).toBeDefined();
    // Fixed code retries (H0=9 != H1=12) and the accepted attempt
    // delivers rev10 (11, 12 burned inside the finished block).
    expect(result.changes.wallets.map((row) => row.id)).toEqual([rev10Id]);
    expect(result.nextCursor).toBeGreaterThanOrEqual(10);
    expect(result.hasMore).toBe(false);

    const followUp = await getSyncPull(db, {
      userId,
      sinceRevision: result.nextCursor,
      limit: 500
    });
    const union = [
      ...result.changes.wallets.map((row) => row.id),
      ...followUp.changes.wallets.map((row) => row.id)
    ];
    expect(union.filter((id) => id === rev10Id)).toHaveLength(1);

    // Sanity: from the original cursor the row is still there
    // (under the old logic it was permanently behind cursor 12).
    const sanity = await getSyncPull(db, { userId, sinceRevision: 9, limit: 500 });
    expect(sanity.changes.wallets.map((row) => row.id)).toEqual([rev10Id]);
  });
});
