import type { Db } from '@/server/db/client.server';
import {
  MAX_TOKEN_NAME_LENGTH,
  createToken,
  listTokens,
  revokeToken,
  type CreatedToken,
  type McpTokenScope,
  type TokenSummary
} from '@/server/mcp/token.server';

// Server-only cores for the Settings -> API Tokens page. WHY a separate
// .server module (Task 12 read-services pattern): tokens.functions.ts is
// imported by the client route, and TanStack Start's import protection
// denies .server imports used outside createServerFn handlers in
// client-reachable files. Every core takes `db` and `userId` explicitly
// (the userId always comes from the server session at the fn boundary,
// never from client input) so DB-gated tests exercise the exact code
// paths the server functions run.
//
// All token hashing/lookup/storage stays in the Task 1 services in
// @/server/mcp/token.server; these cores only add the dashboard's
// expiry-in-days input shape and input validation. Nothing here ever
// logs or returns token material beyond CreatedToken.plaintext, which
// the create dialog shows exactly once.

export type { CreatedToken, McpTokenScope, TokenSummary };

const VALID_SCOPES: readonly McpTokenScope[] = ['read', 'read_write'];
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const listMyTokensCore = async (
  db: Db,
  params: { userId: string }
): Promise<TokenSummary[]> => listTokens(db, { userId: params.userId });

export const createMyTokenCore = async (
  db: Db,
  params: {
    userId: string;
    name: string;
    scope: McpTokenScope;
    expiresInDays: number | null;
  }
): Promise<CreatedToken> => {
  const name = params.name.trim();
  // 'Invalid ' prefix matches the Task 12/13 fns' error mapping so the
  // server function can surface a clean generic message without
  // echoing the rejected input.
  if (!name || name.length > MAX_TOKEN_NAME_LENGTH) {
    throw new Error('Invalid token name.');
  }
  if (!VALID_SCOPES.includes(params.scope)) {
    throw new Error('Invalid token scope.');
  }
  if (
    params.expiresInDays !== null &&
    (!Number.isInteger(params.expiresInDays) || params.expiresInDays <= 0)
  ) {
    throw new Error('Invalid token expiry.');
  }

  const expiresAt =
    params.expiresInDays === null ? null : new Date(Date.now() + params.expiresInDays * MS_PER_DAY);

  return createToken(db, {
    userId: params.userId,
    name,
    scope: params.scope,
    expiresAt
  });
};

export const revokeMyTokenCore = async (
  db: Db,
  params: { userId: string; id: string }
): Promise<{ revoked: boolean }> => revokeToken(db, { userId: params.userId, id: params.id });
