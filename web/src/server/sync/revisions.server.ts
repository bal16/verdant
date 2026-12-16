import { and, eq, sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { syncCounters, syncRevisionBlocks } from '../db/schema';

// Allocates the next `count` serverRevision values for one user.
//
// The counter advance is a single INSERT ... ON CONFLICT DO UPDATE
// ... RETURNING statement, so concurrent pushes for the same user
// serialize on the counter row and can never receive overlapping
// ranges, while different users advance independently. The statement
// shape is plain insert-builder SQL that runs unchanged on both Db
// variants (neon-http and node-postgres) — the chosen Task 2 push mode
// reserves one revision block this way before applying a batch.
export const allocateRevisions = async (
  db: Db,
  userId: string,
  count: number
): Promise<number[]> => {
  if (count === 0) {
    return [];
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`allocateRevisions count must be a non-negative integer, got ${count}.`);
  }

  const [counter] = await db
    .insert(syncCounters)
    .values({ userId, revision: count })
    .onConflictDoUpdate({
      target: syncCounters.userId,
      set: { revision: sql`${syncCounters.revision} + ${count}` }
    })
    // Bare returning() (the full-row overload both drivers share on
    // the Db union) keeps this statement typed identically on the
    // neon-http and node-postgres variants; only revision is consumed.
    .returning();

  const head = counter.revision;
  return Array.from({ length: count }, (_, index) => head - count + 1 + index);
};

export interface AllocatedRevisionBlock {
  start: number;
  end: number;
}

// How long an `open` block may go without a heartbeat before pull
// stops treating it as a barrier. A live push refreshes its block
// once per planned item (a tombstone item heartbeats once before
// up to two writes) and again before balance recalculation, so
// legitimate execution gaps are the duration of a few statements.
// TTL RESIDUAL (accepted for v1): a live push paused >120s between
// heartbeats — or before its first heartbeat — loses its barrier
// exactly like a crashed one, and a peer may advance past its
// later commits. On the v1 Workers deployment a mid-request
// suspension+resume approximates platform kill, so long pauses are
// rare; for self-hosted/long-pause runtimes this is real, and
// lease fencing is the documented future hardening. Freshness is
// judged on the database clock (heartbeats write now(); pull
// compares against now() - TTL), never app clocks.
export const REVISION_BLOCK_STALE_MS = 120_000;

// Allocates the next `count` revisions for one user AND registers
// the block as `open` in sync_revision_blocks, in ONE statement:
// the counter advance and the registry insert commit atomically, so
// no pull can ever observe advanced counter headroom without also
// observing the open block that explains it. This is the write path
// applySyncPush must use (the bare allocateRevisions above remains
// for the Task 3 contract/tests and reserves revisions without a
// barrier — pull must never be asked to trust it mid-push).
export const allocateRevisionBlock = async (
  db: Db,
  userId: string,
  count: number
): Promise<AllocatedRevisionBlock> => {
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error(`allocateRevisionBlock count must be a positive integer, got ${count}.`);
  }

  const result: unknown = await db.execute(sql`
    WITH updated AS (
      INSERT INTO "sync_counters" ("user_id", "revision")
      VALUES (${userId}, ${count})
      ON CONFLICT ("user_id") DO UPDATE
        SET "revision" = "sync_counters"."revision" + ${count}
      RETURNING "revision"
    ), inserted_block AS (
      INSERT INTO "sync_revision_blocks" ("user_id", "block_start", "block_end", "state")
      SELECT ${userId}, "revision" - ${count} + 1, "revision", 'open' FROM updated
      RETURNING "block_start", "block_end"
    )
    SELECT "block_start", "block_end" FROM inserted_block
  `);
  const rows = (
    Array.isArray(result) ? result : ((result as { rows?: unknown }).rows ?? [])
  ) as Array<{ block_start: number | string; block_end: number | string }>;
  const row = rows[0];
  if (!row) {
    throw new Error('allocateRevisionBlock returned no block row.');
  }
  return { start: Number(row.block_start), end: Number(row.block_end) };
};

// Marks an allocated block finished: every revision inside it that
// will ever commit has committed (or burned as an allowed gap), so
// pull may advance past missing revisions inside the range.
export const finishRevisionBlock = async (
  db: Db,
  userId: string,
  blockStart: number
): Promise<void> => {
  await db
    .update(syncRevisionBlocks)
    .set({ state: 'finished', updatedAt: sql`now()` })
    .where(
      and(
        eq(syncRevisionBlocks.userId, userId),
        eq(syncRevisionBlocks.blockStart, blockStart),
        eq(syncRevisionBlocks.state, 'open')
      )
    );
};

// Refreshes an open block's heartbeat with the DATABASE clock
// (sql`now()`), matching the now()-based freshness predicate in
// pull. applySyncPush calls this once per planned item and again
// before balance recalculation, so the stale-TTL barrier only
// expires for pushes that stop making progress for >TTL — crashed
// pushes, and (the accepted v1 residual) live pushes paused that
// long between heartbeats. See REVISION_BLOCK_STALE_MS above.
export const heartbeatRevisionBlock = async (
  db: Db,
  userId: string,
  blockStart: number
): Promise<void> => {
  await db
    .update(syncRevisionBlocks)
    .set({ updatedAt: sql`now()` })
    .where(
      and(
        eq(syncRevisionBlocks.userId, userId),
        eq(syncRevisionBlocks.blockStart, blockStart),
        eq(syncRevisionBlocks.state, 'open')
      )
    );
};
