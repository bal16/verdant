import type { Db } from '../db/client.server';
import { mcpAudit } from '../db/schema';

// One audit row per MCP tool call. Metadata only by contract: callers pass
// the tool name, status, row count and error name, never payload content
// (amounts, notes, emails) or token material.
export const writeAudit = async (
  db: Db,
  params: {
    userId: string;
    tokenId: string | null;
    tool: string;
    status: 'ok' | 'error';
    rowCount: number | null;
    errorName: string | null;
  }
): Promise<void> => {
  await db.insert(mcpAudit).values({
    id: crypto.randomUUID(),
    userId: params.userId,
    tokenId: params.tokenId,
    tool: params.tool,
    status: params.status,
    rowCount: params.rowCount,
    errorName: params.errorName
  });
};
