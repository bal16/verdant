import { sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';

export const RATE_LIMIT_MAX_REQUESTS = 60;

// Fixed one-minute window per token. The window start is computed in SQL
// from the caller's `now` (date_trunc) rather than from the database clock,
// so callers and tests share one clock, and the upsert is a single atomic
// statement: concurrent requests can never both read the same count.
export const consumeRateLimit = async (
  db: Db,
  params: { tokenId: string; now: Date }
): Promise<{ allowed: boolean; count: number }> => {
  const result: unknown = await db.execute(sql`
    INSERT INTO "mcp_rate_limits" ("token_id", "window_start", "count")
    VALUES (${params.tokenId}, date_trunc('minute', ${params.now}::timestamptz), 1)
    ON CONFLICT ("token_id", "window_start") DO UPDATE
      SET "count" = "mcp_rate_limits"."count" + 1
    RETURNING "count"
  `);
  // db.execute shapes differ per driver (neon-http returns rows directly,
  // node-postgres wraps them), same normalization as revisions.server.ts.
  const rows = (
    Array.isArray(result) ? result : ((result as { rows?: unknown }).rows ?? [])
  ) as Array<{ count: number | string }>;
  const count = Number(rows[0]?.count ?? 0);
  return { allowed: count <= RATE_LIMIT_MAX_REQUESTS, count };
};
