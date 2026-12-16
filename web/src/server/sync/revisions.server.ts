import { sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { syncCounters } from '../db/schema';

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
