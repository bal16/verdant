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

const MAX_PULL_LIMIT = 2000;
const DEFAULT_PULL_LIMIT = 500;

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
//   over revisions that are provably finished: up to the counter
//   head read BEFORE the row snapshot, capped at barrier-1 while an
//   open block bars progress, and never below sinceRevision.
//
// WHY the block registry makes this safe (Task 8 review M1): a push
// allocates its revision block atomically with registering it as
// `open`, executes writes while heartbeating, and marks it
// `finished` in a finally. Two invariants follow:
// (I1) No-skip. The barrier (smallest fresh open blockStart) is read
// BEFORE the single-statement row snapshot, and rows at/above the
// barrier are withheld. If the block finishes between the barrier
// read and the snapshot, we merely withhold rows that are already
// committed and ask the client to retry — safe. Rows below the
// barrier belong to earlier blocks; the smallest open block means
// every earlier block is finished, so all their writes committed
// before the barrier read, hence before the snapshot: nothing at or
// below a returned cursor can commit late.
// (I2) No-stall. Permanent holes live only inside finished blocks
// (failed push, burned conditional upsert) or behind a crashed
// push's block once its heartbeat ages past REVISION_BLOCK_STALE_MS;
// neither is a barrier, so pull advances past missing revisions
// instead of waiting for contiguity that will never come. A crashed
// push therefore delays pull by at most the TTL, while a live push
// (heartbeating per write) is never waited out prematurely.
export const getSyncPull = async (
  db: Db,
  params: GetSyncPullParams
): Promise<GetSyncPullResult> => {
  const { userId } = params;
  const sinceRevision = normalizeSinceRevision(params.sinceRevision);
  const limit = normalizeLimit(params.limit);

  // (1) Barrier BEFORE the counter/snapshot reads, for the reason
  // above: a barrier read after the snapshot could miss a block
  // that finished mid-pull and let the cursor jump over rows that
  // committed after the snapshot but inside that block.
  const staleThreshold = new Date(Date.now() - REVISION_BLOCK_STALE_MS);
  const [barrierBlock] = await db
    .select({ blockStart: syncRevisionBlocks.blockStart })
    .from(syncRevisionBlocks)
    .where(
      and(
        eq(syncRevisionBlocks.userId, userId),
        eq(syncRevisionBlocks.state, 'open'),
        gt(syncRevisionBlocks.blockEnd, sinceRevision),
        gt(syncRevisionBlocks.updatedAt, staleThreshold)
      )
    )
    .orderBy(asc(syncRevisionBlocks.blockStart))
    .limit(1);
  const barrierStart = barrierBlock ? Number(barrierBlock.blockStart) : undefined;

  // (2) Counter head BEFORE the row snapshot. This — never a head
  // read after the snapshot — bounds how far an empty page may
  // advance the cursor: revisions at/below it committed before this
  // read, hence are visible to the snapshot that follows.
  const headBefore = await readCounterHead(db, userId);

  // (3) Row snapshot: ONE statement over a UNION ALL of all five
  // tables, so every table reads the same snapshot (separate
  // per-table queries could let a row commit between queries and
  // fall behind a cursor derived from a later table). Fetching
  // limit+1 rows doubles as the hasMore probe.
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
  const fetched: PullCandidateRow[] = rawRows.map((row) => ({
    revision: Number(row.rev),
    kind: row.kind as PullCandidateRow['kind'],
    payload: row.payload
  }));

  // (4) Diagnostic head read AFTER the snapshot (never used to
  // advance the cursor — rows it implies may be absent from the
  // snapshot above).
  const headAfter = await readCounterHead(db, userId);

  // Rows at/above the barrier are withheld as one suffix of the
  // ascending fetch (every deliverable revision is < barrierStart
  // <= every withheld revision), so the page is a clean prefix.
  const deliverable =
    barrierStart === undefined ? fetched : fetched.filter((row) => row.revision < barrierStart);
  const page = deliverable.slice(0, limit);
  const withheldCount = fetched.length - deliverable.length;
  const hasMore = deliverable.length > limit || withheldCount > 0;

  let nextCursor: number;
  if (page.length > 0) {
    nextCursor = page[page.length - 1]?.revision ?? sinceRevision;
  } else {
    const ceiling =
      barrierStart === undefined ? headBefore : Math.min(headBefore, barrierStart - 1);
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

  const headRevision = Math.max(headBefore, headAfter, nextCursor);

  return { headRevision, nextCursor, hasMore, changes };
};
