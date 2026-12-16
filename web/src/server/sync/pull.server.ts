import { and, asc, eq, gt, sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { syncCounters, syncRevisionBlocks } from '../db/schema';
import { REVISION_BLOCK_STALE_MS } from './revisions.server';
import { syncPayloadSchema, type SyncPayload } from './sync-contract';

export interface GetSyncPullParams {
  userId: string;
  sinceRevision: number;
  limit: number;
}

export interface GetSyncPullResult {
  headRevision: number;
  nextCursor: number;
  hasMore: boolean;
  changes: SyncPayload;
}

// Deterministic test seam ONLY: production callers (the pull route)
// never pass hooks. `afterBarrierRead` runs after an attempt's
// barrier read and before its head read; `afterSnapshotRead` runs
// after the snapshot rows are materialized and before the barrier/
// head re-reads. Together they let a test inject a concurrent
// allocation (and its commits/finish) at any exact point inside
// the validation window.
export interface GetSyncPullHooks {
  afterBarrierRead?: (info: {
    attempt: number;
    barrierStart: number | undefined;
  }) => Promise<void> | void;
  afterSnapshotRead?: (info: { attempt: number }) => Promise<void> | void;
}

const MAX_PULL_LIMIT = 2000;
const DEFAULT_PULL_LIMIT = 500;
// Bounded revalidation attempts (see the loop in getSyncPull). Five
// is generous for ordinary push/pull overlap — a mismatch requires
// a real allocation/finish inside a few milliseconds of reads —
// while keeping worst-case pull latency finite under churn.
const MAX_PULL_ATTEMPTS = 5;

interface PullCandidateRow {
  revision: number;
  kind: 'tombstones' | 'categories' | 'wallets' | 'budgets' | 'transactions';
  payload: Record<string, unknown>;
}

const normalizeSinceRevision = (sinceRevision: number): number =>
  Number.isFinite(sinceRevision) ? Math.max(0, Math.floor(sinceRevision)) : 0;

const normalizeLimit = (limit: number): number => {
  if (!Number.isFinite(limit)) {
    return DEFAULT_PULL_LIMIT;
  }
  return Math.min(MAX_PULL_LIMIT, Math.max(1, Math.floor(limit)));
};

const readCounterHead = async (db: Db, userId: string): Promise<number> => {
  const [counter] = await db
    .select({ revision: syncCounters.revision })
    .from(syncCounters)
    .where(eq(syncCounters.userId, userId));
  return counter ? Number(counter.revision) : 0;
};

// Smallest fresh open blockStart for this user beyond `since`, or
// undefined. Freshness is judged by the DATABASE clock on both
// sides (heartbeats/finish write now(); this predicate compares
// against now() - TTL with the TTL as a bound parameter), so app
// clocks can never skew the barrier.
const readBarrierStart = async (
  db: Db,
  userId: string,
  sinceRevision: number
): Promise<number | undefined> => {
  const [barrierBlock] = await db
    .select({ blockStart: syncRevisionBlocks.blockStart })
    .from(syncRevisionBlocks)
    .where(
      and(
        eq(syncRevisionBlocks.userId, userId),
        eq(syncRevisionBlocks.state, 'open'),
        gt(syncRevisionBlocks.blockEnd, sinceRevision),
        sql`${syncRevisionBlocks.updatedAt} > now() - (${REVISION_BLOCK_STALE_MS} * interval '1 millisecond')`
      )
    )
    .orderBy(asc(syncRevisionBlocks.blockStart))
    .limit(1);
  return barrierBlock ? Number(barrierBlock.blockStart) : undefined;
};

// One statement over a UNION ALL of all five tables, so every table
// reads the same snapshot (separate per-table queries could let a
// row commit between queries and fall behind a cursor derived from
// a later table). Fetching limit+1 rows doubles as the hasMore
// probe.
const fetchPullCandidates = async (
  db: Db,
  userId: string,
  sinceRevision: number,
  limit: number
): Promise<PullCandidateRow[]> => {
  const result: unknown = await db.execute(sql`
    SELECT "rev", "kind", "payload" FROM (
      (
        SELECT "server_revision" AS "rev", 'wallets'::text AS "kind",
          jsonb_build_object(
            'id', "id", 'name', "name", 'type', "type", 'icon', "icon",
            'balance', "balance", 'initialBalance', "initial_balance",
            'createdAt', "created_at", 'updatedAt', "updated_at"
          ) AS "payload"
        FROM "wallets"
        WHERE "user_id" = ${userId} AND "server_revision" > ${sinceRevision}
      )
      UNION ALL
      (
        SELECT "server_revision" AS "rev", 'categories'::text AS "kind",
          jsonb_build_object(
            'id', "id", 'name', "name", 'type', "type", 'icon', "icon",
            'color', "color",
            'createdAt', "created_at", 'updatedAt', "updated_at"
          ) AS "payload"
        FROM "categories"
        WHERE "user_id" = ${userId} AND "server_revision" > ${sinceRevision}
      )
      UNION ALL
      (
        SELECT "server_revision" AS "rev", 'budgets'::text AS "kind",
          jsonb_build_object(
            'id', "id", 'categoryId', "category_id", 'amount', "amount",
            'period', "period", 'startDate', "start_date", 'endDate', "end_date",
            'createdAt', "created_at", 'updatedAt', "updated_at"
          ) AS "payload"
        FROM "budgets"
        WHERE "user_id" = ${userId} AND "server_revision" > ${sinceRevision}
      )
      UNION ALL
      (
        SELECT "server_revision" AS "rev", 'transactions'::text AS "kind",
          jsonb_build_object(
            'id', "id", 'walletId', "wallet_id", 'categoryId', "category_id",
            'amount', "amount", 'type', "type",
            'targetWalletId', "target_wallet_id", 'notes', "notes",
            'transactionDate', "transaction_date", 'syncedAt', "synced_at",
            'createdAt', "created_at", 'updatedAt', "updated_at"
          ) AS "payload"
        FROM "transactions"
        WHERE "user_id" = ${userId} AND "server_revision" > ${sinceRevision}
      )
      UNION ALL
      (
        SELECT "server_revision" AS "rev", 'tombstones'::text AS "kind",
          jsonb_build_object(
            'id', "id", 'tableName', "table_name", 'deletedAt', "deleted_at"
          ) AS "payload"
        FROM "tombstones"
        WHERE "user_id" = ${userId} AND "server_revision" > ${sinceRevision}
      )
    ) AS "combined"
    ORDER BY "rev" ASC
    LIMIT ${limit + 1}
  `);
  const rawRows = (
    Array.isArray(result) ? result : ((result as { rows?: unknown }).rows ?? [])
  ) as Array<{ rev: number | string; kind: string; payload: Record<string, unknown> }>;
  return rawRows.map((row) => ({
    revision: Number(row.rev),
    kind: row.kind as PullCandidateRow['kind'],
    payload: row.payload
  }));
};

const emptyChanges = (): SyncPayload =>
  syncPayloadSchema.parse({
    tombstones: [],
    categories: [],
    wallets: [],
    budgets: [],
    transactions: []
  });

// Reads this user's domain + tombstone rows with
// serverRevision > sinceRevision, oldest first across ALL tables,
// capped at `limit` rows in total. `changes` carries contract fields
// only (userId/serverRevision are stripped by construction: each
// branch builds its payload with jsonb_build_object over contract
// columns) and is validated/normalized through syncPayloadSchema, so
// dates leave here as Date objects and serialize to ISO strings at
// the HTTP boundary, which the mobile Zod date union accepts.
//
// CURSOR CONTRACT (the only value a client may store is nextCursor):
// - headRevision is diagnostic counter head; it may exceed committed
//   rows while a push is in flight, and it is reported at at least
//   nextCursor so the invariant nextCursor <= headRevision always
//   holds (a caller cursor ahead of the counter is never rewound).
// - When a page is returned, nextCursor is the last delivered
//   revision. When nothing is delivered, nextCursor advances only
//   over revisions that are provably finished: up to the ACCEPTED
//   attempt's head (H0 == H1 == H2 below), capped at barrier-1
//   while an open block bars progress, and never below
//   sinceRevision.
// - If the validation window churns on every attempt (see below),
//   the page is empty with nextCursor = sinceRevision and
//   hasMore = true: the client retries the same cursor later.
//
// WHY the block registry + revalidation loop make this safe
// (Task 8 review M1, Task 9 review C1): a push allocates its
// revision block atomically with registering it as `open`,
// executes writes while heartbeating per planned item, and marks
// it `finished` in a finally. Each pull attempt samples counter
// head H0 FIRST, then reads barrier B1 and head H1, takes the row
// snapshot, then re-reads barrier B2 and head H2, accepting the
// page ONLY if H0 == H1 == H2 && B1 == B2:
// (I1) No-skip. The counter is monotonic in every production path
// (allocators only add; no decrement exists anywhere), so equal
// heads at both ends of the window prove ZERO allocations anywhere
// inside it — including a block that allocates AND finishes
// between B1 and H1, which the H1/H2 pair alone cannot see (R1).
// A finish or stale-transition of the barrier block changes B,
// also retrying. On an accepted attempt nothing affecting the
// page changed inside the window: blocks open at B1 withhold
// their rows (revision >= B1), every earlier block was already
// finished at B1 (writes committed before the snapshot), and any
// allocation after the final head read starts above the accepted
// head, hence above any cursor derived from it. Transitions in
// blocks above the smallest barrier cannot affect rows below it,
// which caps the cursor.
// (I2) No-stall. Permanent holes live only inside finished blocks
// (failed push, burned conditional upsert) or behind a block whose
// heartbeat aged past REVISION_BLOCK_STALE_MS; neither is a
// barrier, so pull advances past missing revisions instead of
// waiting for contiguity that will never come. TTL RESIDUAL: a
// live push paused >120s between heartbeats (or before its first
// heartbeat) loses its barrier and a peer may advance past its
// later commits — accepted for the v1 Workers deployment (mid-
// request suspension+resume approximates platform kill) but real
// for self-hosted/long-pause runtimes; lease fencing is the
// documented future hardening.
export const getSyncPull = async (
  db: Db,
  params: GetSyncPullParams,
  hooks?: GetSyncPullHooks
): Promise<GetSyncPullResult> => {
  const { userId } = params;
  const sinceRevision = normalizeSinceRevision(params.sinceRevision);
  const limit = normalizeLimit(params.limit);

  let lastHead = 0;
  for (let attempt = 1; attempt <= MAX_PULL_ATTEMPTS; attempt += 1) {
    // H0 FIRST, before the barrier read: equal heads H0==H1==H2
    // prove zero allocations anywhere in the window, because the
    // counter never decreases — an allocate-and-finish between B1
    // and H1 (invisible to B1/B2 and H1/H2) still moves H0 -> H1.
    const head0 = await readCounterHead(db, userId);
    const barrierStart1 = await readBarrierStart(db, userId, sinceRevision);
    await hooks?.afterBarrierRead?.({ attempt, barrierStart: barrierStart1 });
    const head1 = await readCounterHead(db, userId);
    const fetched = await fetchPullCandidates(db, userId, sinceRevision, limit);
    await hooks?.afterSnapshotRead?.({ attempt });
    const barrierStart2 = await readBarrierStart(db, userId, sinceRevision);
    const head2 = await readCounterHead(db, userId);
    lastHead = Math.max(lastHead, head0, head1, head2);

    // Accept only a window with no observable change: B1==B2 under
    // exact value comparison (undefined counts) and H0==H1==H2.
    if (barrierStart1 !== barrierStart2 || head0 !== head1 || head1 !== head2) {
      continue;
    }

    // Rows at/above the barrier are withheld as one suffix of the
    // ascending fetch (every deliverable revision is < barrier
    // <= every withheld revision), so the page is a clean prefix.
    const deliverable =
      barrierStart1 === undefined ? fetched : fetched.filter((row) => row.revision < barrierStart1);
    const page = deliverable.slice(0, limit);
    const withheldCount = fetched.length - deliverable.length;
    const hasMore = deliverable.length > limit || withheldCount > 0;

    let nextCursor: number;
    if (page.length > 0) {
      nextCursor = page[page.length - 1]?.revision ?? sinceRevision;
    } else {
      const ceiling = barrierStart1 === undefined ? head1 : Math.min(head1, barrierStart1 - 1);
      nextCursor = Math.max(sinceRevision, ceiling);
    }

    const grouped: SyncPayload = {
      tombstones: [],
      categories: [],
      wallets: [],
      budgets: [],
      transactions: []
    };
    for (const row of page) {
      switch (row.kind) {
        case 'tombstones':
          grouped.tombstones.push(row.payload as SyncPayload['tombstones'][number]);
          break;
        case 'categories':
          grouped.categories.push(row.payload as SyncPayload['categories'][number]);
          break;
        case 'wallets':
          grouped.wallets.push(row.payload as SyncPayload['wallets'][number]);
          break;
        case 'budgets':
          grouped.budgets.push(row.payload as SyncPayload['budgets'][number]);
          break;
        case 'transactions':
          grouped.transactions.push(row.payload as SyncPayload['transactions'][number]);
          break;
      }
    }
    const changes = syncPayloadSchema.parse(grouped);

    const headRevision = Math.max(head0, head1, head2, nextCursor);
    return { headRevision, nextCursor, hasMore, changes };
  }

  // Exhaustion: the window never validated. Deliver nothing, keep
  // the caller's cursor, and signal retry — never guess a cursor
  // across an unvalidated window.
  return {
    headRevision: Math.max(lastHead, sinceRevision),
    nextCursor: sinceRevision,
    hasMore: true,
    changes: emptyChanges()
  };
};
